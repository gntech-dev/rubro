import { generateKeyPairSync } from 'node:crypto';
import 'reflect-metadata';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../src/modules/database/database.service';
import { EcfTransmissionService } from '../src/modules/fiscal/ecf-transmission.service';

const COMPANY_ID = '00000000-0000-0000-0000-000000000001';
const INVOICE_ID = '00000000-0000-0000-0000-000000000002';

function makeMockFetch(estado: string, mensajes = [{ codigo: 1, valor: estado }]) {
  return vi.fn<typeof fetch>(async (url) => {
    const target = String(url);
    if (target.includes('/semilla')) {
      return new Response('<?xml version="1.0"?><SemillaModel><valor>SEED</valor></SemillaModel>', {
        status: 200,
        headers: { 'content-type': 'text/xml' },
      });
    }
    if (target.includes('/validarsemilla')) {
      return new Response(
        JSON.stringify({ token: 'tok-test', expira: '2030-01-01T00:00:00Z', expedido: '2026-12-30T00:00:00Z' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (target.includes('/facturaselectronicas')) {
      return new Response(JSON.stringify({ trackId: 'TRK-001', mensaje: 'Recibido' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (target.includes('/consultas/estado')) {
      return new Response(
        JSON.stringify({
          trackId: 'TRK-001',
          codigo: estado === 'Aceptado' ? '1' : estado === 'Rechazado' ? '2' : '3',
          estado,
          rnc: '101001577',
          encf: 'E320000000001',
          secuenciaUtilizada: true,
          fechaRecepcion: '2026-12-30T00:00:00Z',
          mensajes,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response('not found', { status: 404 });
  });
}

describe('POS-07 e-CF XMLDSig signing and transmission', () => {
  let privateKeyPem = '';

  beforeAll(() => {
    const pair = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    privateKeyPem = pair.privateKey;
  });

  function createHarness(initialStatus: 'ISSUED_PENDING_DGII' | 'ACCEPTED' = 'ISSUED_PENDING_DGII', eNcf = 'E320000000001') {
    let invoiceStatus = initialStatus;
    let savedSecurityCode: string | null = null;
    let savedSubmission: Record<string, unknown> | null = null;
    const recordTransmission = vi.fn(async (input: Record<string, unknown>) => {
      invoiceStatus = input.invoiceStatus as 'ISSUED_PENDING_DGII' | 'ACCEPTED';
      savedSecurityCode = (input.securityCode as string | null) ?? savedSecurityCode;
      savedSubmission = input;
      return { submission: input, invoice: { id: INVOICE_ID, status: invoiceStatus } };
    });

    const database = {
      resolveCompanyId: async () => COMPANY_ID,
      repositories: {
        ecf: {
          getInvoiceForTransmission: async () => ({
            invoice: {
              id: INVOICE_ID,
              companyId: COMPANY_ID,
              customerId: null,
              documentType: eNcf.slice(0, 3),
              emitterTaxId: '101001577',
              emitterName: 'Mi Empresa SRL',
              eNcf,
              status: invoiceStatus,
              currency: 'DOP',
              exchangeRate: '1.0000',
              paymentType: '1',
              subtotal: '100.0000',
              discountTotal: '0.0000',
              taxTotal: '18.0000',
              grandTotal: '118.0000',
              securityCode: savedSecurityCode,
              qrUrl: null,
              issueDate: new Date('2026-12-30T12:00:00Z'),
            },
            company: {
              taxId: '101001577',
              legalName: 'Mi Empresa SRL',
              tradeName: 'Mi Empresa',
              address: 'Av. Winston Churchill #100',
              email: 'facturacion@empresa.do',
            },
            lines: [
              {
                lineNumber: 1,
                name: 'Café molido',
                description: null,
                itemType: 'PRODUCT',
                quantity: '1.0000',
                unitPrice: '100.0000',
                discountRatePercent: '0.0000',
                taxCategory: 'STANDARD',
                taxableAmount: '100.0000',
                taxAmount: '18.0000',
              },
            ],
            customer: null,
            submission: savedSubmission
              ? {
                  environment: savedSubmission.environment,
                  status: savedSubmission.submissionStatus,
                  trackId: savedSubmission.trackId,
                  securityCode: savedSubmission.securityCode,
                }
              : null,
            activeCertificate: null,
          }),
          recordTransmission,
          listSubmissions: async () => (savedSubmission ? [savedSubmission] : []),
        },
      },
    } as unknown as DatabaseService;

    return {
      service: new EcfTransmissionService(database),
      recordTransmission,
      getInvoiceStatus: () => invoiceStatus,
    };
  }

  it('signs XML, transmits to DGII, marks ACCEPTED, and avoids resending already accepted invoices', async () => {
    const { service, recordTransmission } = createHarness();
    const fetchMock = makeMockFetch('Aceptado');

    const result = await service.transmitInvoice(INVOICE_ID, {
      companyId: COMPANY_ID,
      environment: 'precert',
      privateKeyPem,
      fetchImpl: fetchMock,
    });

    expect(result.signatureValid).toBe(true);
    expect(result.securityCode).toHaveLength(6);
    expect(result.trackId).toBe('TRK-001');
    expect(result.invoiceStatus).toBe('ACCEPTED');
    expect(result.submissionStatus).toBe('ACCEPTED');
    expect(recordTransmission).toHaveBeenCalledTimes(1);

    // Second call returns ACCEPTED without hitting DGII or reserving anything
    const replay = await service.transmitInvoice(INVOICE_ID, {
      companyId: COMPANY_ID,
      privateKeyPem,
      fetchImpl: fetchMock,
    });
    expect(replay.invoiceStatus).toBe('ACCEPTED');
    expect(recordTransmission).toHaveBeenCalledTimes(1);
  });

  it('marks invoice REJECTED on DGII rejection and keeps pending on En Proceso', async () => {
    const rejectedHarness = createHarness();
    const rejected = await rejectedHarness.service.transmitInvoice(INVOICE_ID, {
      privateKeyPem,
      fetchImpl: makeMockFetch('Rechazado', [{ codigo: 201, valor: 'RNC inválido' }]),
    });
    expect(rejected.invoiceStatus).toBe('REJECTED');
    expect(rejected.submissionStatus).toBe('REJECTED');
    expect(rejected.messages[0]?.valor).toBe('RNC inválido');

    const pendingHarness = createHarness();
    const pending = await pendingHarness.service.transmitInvoice(INVOICE_ID, {
      privateKeyPem,
      fetchImpl: makeMockFetch('En Proceso'),
    });
    expect(pending.invoiceStatus).toBe('ISSUED_PENDING_DGII');
    expect(pending.submissionStatus).toBe('SUBMITTED');
  });

  it('keeps invoice ISSUED_PENDING_DGII on network error and recovers on retry with same eNcf', async () => {
    const { service } = createHarness();
    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('ECONNRESET');
    });

    const failed = await service.transmitInvoice(INVOICE_ID, {
      privateKeyPem,
      fetchImpl: failingFetch,
    });
    expect(failed.invoiceStatus).toBe('ISSUED_PENDING_DGII');
    expect(failed.submissionStatus).toBe('FAILED');
    expect(failed.error).toContain('ECONNRESET');

    const recovered = await service.transmitInvoice(INVOICE_ID, {
      privateKeyPem,
      fetchImpl: makeMockFetch('Aceptado'),
    });
    expect(recovered.eNcf).toBe('E320000000001');
    expect(recovered.invoiceStatus).toBe('ACCEPTED');
    expect(recovered.submissionStatus).toBe('ACCEPTED');
  });

  it('rejects non-electronic series B invoices', async () => {
    const { service } = createHarness('ISSUED_PENDING_DGII', 'B0200000001');
    await expect(
      service.transmitInvoice(INVOICE_ID, { privateKeyPem, fetchImpl: makeMockFetch('Aceptado') }),
    ).rejects.toThrow(/serie electrónica/i);
  });
});
