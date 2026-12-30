import { createPublicKey } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  buildDgiiQrUrl,
  buildEcfXml,
  DgiiEcfClient,
  type DgiiEnvironment,
  type DoEcfTypeCode,
} from '@rubro/locale-do';
import { signEcfXml, verifyEcfXmlSignature } from '@rubro/locale-do/server';
import Decimal from 'decimal.js';
import { DatabaseService } from '../database/database.service';

export interface TransmitEcfInput {
  companyId?: string;
  environment?: DgiiEnvironment;
  dryRun?: boolean;
  /**
   * Llave privada/certificado PEM opcional para pruebas controladas con certificados sintéticos.
   * No se permite en producción salvo habilitación explícita por variable de entorno.
   */
  privateKeyPem?: string;
  certificatePem?: string;
  /** Permite inyectar fetch en pruebas automatizadas sin red externa. */
  fetchImpl?: typeof fetch;
  actorUserId?: string;
}

export interface EcfTransmissionResult {
  invoiceId: string;
  eNcf: string;
  environment: DgiiEnvironment;
  invoiceStatus: 'ISSUED_PENDING_DGII' | 'ACCEPTED' | 'ACCEPTED_CONDITIONAL' | 'REJECTED';
  submissionStatus: 'QUEUED' | 'SUBMITTED' | 'ACCEPTED' | 'ACCEPTED_CONDITIONAL' | 'REJECTED' | 'FAILED';
  trackId: string | null;
  securityCode: string | null;
  signatureValid: boolean;
  qrUrl: string | null;
  messages: Array<{ codigo: number; valor: string }>;
  error?: string;
}

function mapDgiiEstado(estado: string): {
  invoiceStatus: EcfTransmissionResult['invoiceStatus'];
  submissionStatus: EcfTransmissionResult['submissionStatus'];
} {
  const normalized = estado.trim().toLowerCase();
  if (normalized === 'aceptado') {
    return { invoiceStatus: 'ACCEPTED', submissionStatus: 'ACCEPTED' };
  }
  if (normalized === 'aceptado condicional') {
    return { invoiceStatus: 'ACCEPTED_CONDITIONAL', submissionStatus: 'ACCEPTED_CONDITIONAL' };
  }
  if (normalized === 'rechazado') {
    return { invoiceStatus: 'REJECTED', submissionStatus: 'REJECTED' };
  }
  // Nunca marcar como aceptado un comprobante pendiente o en proceso
  return { invoiceStatus: 'ISSUED_PENDING_DGII', submissionStatus: 'SUBMITTED' };
}

@Injectable()
export class EcfTransmissionService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

  async transmitInvoice(
    invoiceId: string,
    input: TransmitEcfInput = {},
  ): Promise<EcfTransmissionResult> {
    const repos = this.database.repositories;
    if (!repos) {
      throw new BadRequestException('La transmisión e-CF requiere PostgreSQL configurado.');
    }

    const companyId = await this.database.resolveCompanyId(input.companyId);
    const ctx = await repos.ecf.getInvoiceForTransmission(companyId, invoiceId);
    if (!ctx) {
      throw new NotFoundException(`Factura ${invoiceId} no encontrada.`);
    }

    const { invoice, company, lines, customer, submission } = ctx;
    if (!invoice.eNcf.startsWith('E')) {
      throw new BadRequestException(
        `El comprobante ${invoice.eNcf} no pertenece a la serie electrónica (E).`,
      );
    }

    const environment: DgiiEnvironment = input.environment ?? 'precert';
    const allowInlineKey =
      process.env.NODE_ENV !== 'production' || process.env.RUBRO_ALLOW_INLINE_SIGNING_KEY === 'true';

    // Si ya fue aceptado, devolver estado actual sin reenviar ni reservar otra secuencia
    if (invoice.status === 'ACCEPTED' || invoice.status === 'ACCEPTED_CONDITIONAL') {
      return {
        invoiceId: invoice.id,
        eNcf: invoice.eNcf,
        environment: (submission?.environment as DgiiEnvironment) ?? environment,
        invoiceStatus: invoice.status,
        submissionStatus: submission?.status ?? invoice.status,
        trackId: submission?.trackId ?? null,
        securityCode: submission?.securityCode ?? invoice.securityCode ?? null,
        signatureValid: true,
        qrUrl: invoice.qrUrl ?? null,
        messages: [],
      };
    }

    const client = new DgiiEcfClient({
      environment,
      dryRun: input.dryRun ?? false,
      fetchImpl: input.fetchImpl,
    });

    // Reutilizar TrackId existente si quedó pendiente en proceso (recuperación tras reinicio)
    if (submission?.trackId && submission.status === 'SUBMITTED' && !input.privateKeyPem) {
      try {
        const statusResp = await client.getTrackStatus({
          token: process.env.DGII_AUTH_TOKEN || '',
          trackId: submission.trackId,
        });
        const mapped = mapDgiiEstado(statusResp.estado);
        await repos.ecf.recordTransmission({
          companyId,
          invoiceId: invoice.id,
          eNcf: invoice.eNcf,
          environment,
          submissionStatus: mapped.submissionStatus,
          invoiceStatus: mapped.invoiceStatus,
          trackId: submission.trackId,
          securityCode: submission.securityCode ?? invoice.securityCode ?? null,
          qrUrl: invoice.qrUrl,
          dgiiResponse: statusResp as unknown as Record<string, unknown>,
          actorUserId: input.actorUserId,
        });
        return {
          invoiceId: invoice.id,
          eNcf: invoice.eNcf,
          environment,
          invoiceStatus: mapped.invoiceStatus,
          submissionStatus: mapped.submissionStatus,
          trackId: submission.trackId,
          securityCode: submission.securityCode ?? invoice.securityCode ?? null,
          signatureValid: true,
          qrUrl: invoice.qrUrl ?? null,
          messages: statusResp.mensajes ?? [],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'No se pudo consultar el estado DGII.';
        await repos.ecf.recordTransmission({
          companyId,
          invoiceId: invoice.id,
          eNcf: invoice.eNcf,
          environment,
          submissionStatus: 'FAILED',
          invoiceStatus: 'ISSUED_PENDING_DGII',
          trackId: submission.trackId,
          securityCode: submission.securityCode ?? invoice.securityCode ?? null,
          qrUrl: invoice.qrUrl,
          dgiiResponse: { error: message },
          actorUserId: input.actorUserId,
        });
        return {
          invoiceId: invoice.id,
          eNcf: invoice.eNcf,
          environment,
          invoiceStatus: 'ISSUED_PENDING_DGII',
          submissionStatus: 'FAILED',
          trackId: submission.trackId,
          securityCode: submission.securityCode ?? invoice.securityCode ?? null,
          signatureValid: false,
          qrUrl: invoice.qrUrl ?? null,
          messages: [],
          error: message,
        };
      }
    }

    const privateKeyPem =
      (allowInlineKey ? input.privateKeyPem?.trim() : undefined) ||
      process.env.RUBRO_SIGNING_PRIVATE_KEY_PEM?.trim();
    const certificatePem =
      (allowInlineKey ? input.certificatePem?.trim() : undefined) ||
      process.env.RUBRO_SIGNING_CERTIFICATE_PEM?.trim();

    if (!privateKeyPem) {
      throw new BadRequestException(
        'No hay llave de firma configurada para emitir el e-CF. Carga el certificado digital o define RUBRO_SIGNING_PRIVATE_KEY_PEM.',
      );
    }

    const ecfType = invoice.documentType.slice(1) as DoEcfTypeCode;
    const emitterTaxId = invoice.emitterTaxId ?? company?.taxId ?? '';
    const emitterName = invoice.emitterName ?? company?.legalName ?? '';

    let taxableBase18 = new Decimal(0);
    let taxableBase16 = new Decimal(0);
    let exemptAmount = new Decimal(0);
    let itbis18 = new Decimal(0);
    let itbis16 = new Decimal(0);

    const xmlItems = lines.map((l) => {
      const qty = new Decimal(l.quantity);
      const unitPrice = new Decimal(l.unitPrice);
      const gross = qty.times(unitPrice);
      const discPct = new Decimal(l.discountRatePercent || 0);
      const discountAmount = gross.times(discPct).dividedBy(100).toDecimalPlaces(2);
      const lineTaxable = new Decimal(l.taxableAmount);
      const lineTax = new Decimal(l.taxAmount);
      const taxRatePercent =
        l.taxCategory === 'STANDARD' ? '18.00' : l.taxCategory === 'REDUCED' ? '16.00' : '0.00';

      if (l.taxCategory === 'STANDARD') {
        taxableBase18 = taxableBase18.plus(lineTaxable);
        itbis18 = itbis18.plus(lineTax);
      } else if (l.taxCategory === 'REDUCED') {
        taxableBase16 = taxableBase16.plus(lineTaxable);
        itbis16 = itbis16.plus(lineTax);
      } else {
        exemptAmount = exemptAmount.plus(lineTaxable);
      }

      return {
        lineNumber: l.lineNumber,
        name: l.name,
        description: l.description ?? undefined,
        itemType: l.itemType,
        quantity: qty.toFixed(4),
        unitPrice: unitPrice.toFixed(4),
        discountAmount: discountAmount.gt(0) ? discountAmount.toFixed(2) : undefined,
        taxCategory: l.taxCategory,
        taxRatePercent,
        taxableAmount: lineTaxable.toFixed(2),
        taxAmount: lineTax.toFixed(2),
      };
    });

    const xml = buildEcfXml({
      ecfType,
      eNcf: invoice.eNcf,
      issueDate: invoice.issueDate,
      currency: invoice.currency,
      exchangeRate: new Decimal(invoice.exchangeRate).toFixed(4),
      paymentType: (invoice.paymentType || '1') as '1' | '2' | '3',
      emitter: {
        taxId: emitterTaxId,
        legalName: emitterName,
        tradeName: company?.tradeName ?? undefined,
        address: company?.address ?? undefined,
        email: company?.email ?? undefined,
      },
      ...(customer?.taxId
        ? {
            buyer: {
              taxId: customer.taxId,
              legalName: customer.legalName,
              address: customer.address ?? undefined,
              email: customer.email ?? undefined,
            },
          }
        : {}),
      items: xmlItems,
      taxableBase18: taxableBase18.toFixed(2),
      taxableBase16: taxableBase16.toFixed(2),
      exemptAmount: exemptAmount.toFixed(2),
      itbis18: itbis18.toFixed(2),
      itbis16: itbis16.toFixed(2),
      totalItbis: new Decimal(invoice.taxTotal).toFixed(2),
      totalAmount: new Decimal(invoice.grandTotal).toFixed(2),
    });

    const signed = signEcfXml({
      xml,
      privateKeyPem,
      certificatePem,
    });

    const verifyKey =
      certificatePem ||
      createPublicKey(privateKeyPem).export({ type: 'spki', format: 'pem' }).toString();
    const verification = verifyEcfXmlSignature(signed.signedXml, verifyKey);
    if (!verification.valid) {
      throw new BadRequestException(
        `La verificación de firma XMLDSig falló: ${verification.reason ?? 'firma inválida'}.`,
      );
    }

    const qrUrl = buildDgiiQrUrl({
      environment,
      emitterRnc: emitterTaxId,
      eNcf: invoice.eNcf,
      issueDate: invoice.issueDate,
      signatureDateTime: new Date(),
      grandTotal: new Decimal(invoice.grandTotal).toFixed(2),
      securityCode: signed.securityCode,
      isConsumptionSummary:
        invoice.documentType === 'E32' && Number(invoice.grandTotal) < 250000,
      ...(customer?.taxId ? { buyerTaxId: customer.taxId } : {}),
    });

    try {
      const seedXml = await client.requestSeed();
      const auth = await client.authenticateWithSignedSeed(seedXml);
      const submitResp = await client.submitEcf({
        token: auth.token,
        signedXml: signed.signedXml,
        fileName: `${emitterTaxId}${invoice.eNcf}.xml`,
      });

      if (!submitResp.trackId) {
        const msg = submitResp.mensaje || submitResp.error || 'DGII no devolvió trackId.';
        await repos.ecf.recordTransmission({
          companyId,
          invoiceId: invoice.id,
          eNcf: invoice.eNcf,
          environment,
          submissionStatus: 'FAILED',
          invoiceStatus: 'ISSUED_PENDING_DGII',
          trackId: null,
          securityCode: signed.securityCode,
          qrUrl,
          dgiiResponse: submitResp as unknown as Record<string, unknown>,
          actorUserId: input.actorUserId,
        });
        return {
          invoiceId: invoice.id,
          eNcf: invoice.eNcf,
          environment,
          invoiceStatus: 'ISSUED_PENDING_DGII',
          submissionStatus: 'FAILED',
          trackId: null,
          securityCode: signed.securityCode,
          signatureValid: true,
          qrUrl,
          messages: [],
          error: msg,
        };
      }

      const statusResp = await client.getTrackStatus({
        token: auth.token,
        trackId: submitResp.trackId,
      });
      const mapped = mapDgiiEstado(statusResp.estado);

      await repos.ecf.recordTransmission({
        companyId,
        invoiceId: invoice.id,
        eNcf: invoice.eNcf,
        environment,
        submissionStatus: mapped.submissionStatus,
        invoiceStatus: mapped.invoiceStatus,
        trackId: submitResp.trackId,
        securityCode: signed.securityCode,
        qrUrl,
        dgiiResponse: {
          submit: submitResp,
          status: statusResp,
        },
        actorUserId: input.actorUserId,
      });

      return {
        invoiceId: invoice.id,
        eNcf: invoice.eNcf,
        environment,
        invoiceStatus: mapped.invoiceStatus,
        submissionStatus: mapped.submissionStatus,
        trackId: submitResp.trackId,
        securityCode: signed.securityCode,
        signatureValid: true,
        qrUrl,
        messages: statusResp.mensajes ?? [],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error de comunicación con DGII.';
      await repos.ecf.recordTransmission({
        companyId,
        invoiceId: invoice.id,
        eNcf: invoice.eNcf,
        environment,
        submissionStatus: 'FAILED',
        invoiceStatus: 'ISSUED_PENDING_DGII',
        trackId: submission?.trackId ?? null,
        securityCode: signed.securityCode,
        qrUrl,
        dgiiResponse: { error: message },
        actorUserId: input.actorUserId,
      });
      return {
        invoiceId: invoice.id,
        eNcf: invoice.eNcf,
        environment,
        invoiceStatus: 'ISSUED_PENDING_DGII',
        submissionStatus: 'FAILED',
        trackId: submission?.trackId ?? null,
        securityCode: signed.securityCode,
        signatureValid: true,
        qrUrl,
        messages: [],
        error: message,
      };
    }
  }

  async listSubmissions(companyId?: string, invoiceId?: string) {
    const repos = this.database.repositories;
    if (!repos) return [];
    const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
    return repos.ecf.listSubmissions(resolvedCompanyId, invoiceId);
  }
}
