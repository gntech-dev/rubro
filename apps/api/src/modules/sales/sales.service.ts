import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Money, type CurrencyCode } from '@rubro/core-domain';
import {
  buildDgiiQrUrl,
  buildEcfXml,
  DominicanTaxCalculator,
  type DoEcfTypeCode,
} from '@rubro/locale-do';
import {
  createCreditNoteSchema,
  createInvoiceSchema,
  createQuoteSchema,
  type SalesLineInput,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { DatabaseService } from '../database/database.service';
import { FiscalComplianceService } from '../fiscal/fiscal-compliance.service';
import {
  Phase1StoreService,
  type ComputedSalesLine,
  type InvoiceRecord,
  type QuoteRecord,
} from '../store/phase1-store.service';

const DEFAULT_EMITTER = {
  taxId: '1-01-00157-7',
  legalName: 'Rubro Demo SRL',
  tradeName: 'Rubro',
  address: 'Santo Domingo, República Dominicana',
};

@Injectable()
export class SalesService {
  private readonly taxCalculator = new DominicanTaxCalculator();

  constructor(
    @Inject(Phase1StoreService) private readonly store: Phase1StoreService,
    @Inject(FiscalComplianceService) private readonly fiscalCompliance: FiscalComplianceService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async createQuote(payload: unknown): Promise<QuoteRecord> {
    const parsed = createQuoteSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de cotización inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const customer = this.database.repositories
      ? await this.database.repositories.customers.findByIdAny(data.customerId)
      : this.store.customers.get(data.customerId);
    if (!customer) {
      throw new NotFoundException(`Cliente ${data.customerId} no encontrado.`);
    }

    const computed = this.computeLines(data.lines, data.currency);
    const now = new Date().toISOString();
    const record: QuoteRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      customerId: data.customerId,
      quoteNumber: this.store.nextQuoteNumber(),
      status: 'DRAFT',
      currency: data.currency,
      validUntil: data.validUntil,
      notes: data.notes,
      lines: computed.lines,
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxTotal: computed.taxTotal,
      grandTotal: computed.grandTotal,
      createdAt: now,
      updatedAt: now,
    };

    this.store.quotes.set(record.id, record);
    return record;
  }

  listQuotes(companyId?: string): QuoteRecord[] {
    const all = Array.from(this.store.quotes.values());
    return companyId ? all.filter((q) => q.companyId === companyId) : all;
  }

  async convertQuoteToInvoice(
    quoteId: string,
    documentType: 'E31' | 'E32' | 'B01' | 'B02' | 'B14' | 'B15' = 'E31',
  ): Promise<InvoiceRecord> {
    const quote = this.store.quotes.get(quoteId);
    if (!quote) {
      throw new NotFoundException(`Cotización ${quoteId} no encontrada.`);
    }

    const invoice = await this.createInvoice({
      companyId: quote.companyId,
      customerId: quote.customerId,
      documentType,
      currency: quote.currency,
      notes: quote.notes,
      lines: quote.lines.map((line) => ({
        itemId: line.itemId,
        name: line.name,
        description: line.description,
        itemType: line.itemType,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discountRatePercent: line.discountRatePercent,
        taxCategory: line.taxCategory,
        priceIncludesTax: false,
      })),
    });

    quote.status = 'CONVERTED';
    quote.convertedInvoiceId = invoice.id;
    quote.updatedAt = new Date().toISOString();
    return invoice;
  }

  async createInvoice(payload: unknown): Promise<InvoiceRecord> {
    const parsed = createInvoiceSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de factura inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const customer = data.customerId
      ? this.database.repositories
        ? await this.database.repositories.customers.findByIdAny(data.customerId)
        : this.store.customers.get(data.customerId)
      : undefined;
    if (data.customerId && !customer) {
      throw new NotFoundException(`Cliente ${data.customerId} no encontrado.`);
    }

    const requiresTaxId = ['E31', 'B01', 'B14', 'B15'].includes(data.documentType);
    if (requiresTaxId && (!customer || !customer.taxId)) {
      throw new BadRequestException(
        `Las facturas ${data.documentType} requieren un cliente con RNC o Cédula válida.`,
      );
    }

    const allocated = await this.fiscalCompliance.allocateNextForCompany(
      data.companyId,
      data.documentType,
    );
    const computed = this.computeLines(data.lines, data.currency);
    const issueDate = new Date();
    const isElectronic = data.documentType.startsWith('E');

    let xml = '';
    let securityCode = '';
    let qrUrl = '';

    if (isElectronic) {
      const ecfType = data.documentType.slice(1) as DoEcfTypeCode;
      xml = buildEcfXml({
        ecfType,
        eNcf: allocated.formattedNumber,
        sequenceExpirationDate: new Date(`${allocated.expiresAt}T23:59:59Z`),
        issueDate,
        currency: data.currency,
        exchangeRate: data.exchangeRate,
        paymentType: data.paymentType,
        emitter: DEFAULT_EMITTER,
        ...(customer && customer.taxId
          ? {
              buyer: {
                taxId: customer.taxId,
                legalName: customer.legalName,
                email: customer.email ?? undefined,
                address: customer.address ?? undefined,
              },
            }
          : {}),
        items: computed.lines.map((l) => ({
          lineNumber: l.lineNumber,
          name: l.name,
          description: l.description,
          itemType: l.itemType,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountAmount: l.discountAmount,
          taxCategory: l.taxCategory,
          taxRatePercent: l.taxRatePercent,
          taxableAmount: l.taxableAmount,
          taxAmount: l.taxAmount,
        })),
        taxableBase18: computed.taxableBase18,
        taxableBase16: computed.taxableBase16,
        exemptAmount: computed.exemptAmount,
        itbis18: computed.itbis18,
        itbis16: computed.itbis16,
        totalItbis: computed.taxTotal,
        totalAmount: computed.grandTotal,
      });

      securityCode = createHash('sha256')
        .update(xml)
        .digest('base64url')
        .slice(0, 6);

      qrUrl = buildDgiiQrUrl({
        environment: (process.env.DGII_ENV as 'precert' | 'cert' | 'prod') ?? 'precert',
        emitterRnc: DEFAULT_EMITTER.taxId,
        buyerTaxId: customer?.taxId ?? undefined,
        eNcf: allocated.formattedNumber,
        issueDate,
        grandTotal: computed.grandTotal,
        signatureDateTime: issueDate,
        securityCode,
        isConsumptionSummary:
          data.documentType === 'E32' && Number(computed.grandTotal) < 250000,
      });
    }

    const now = issueDate.toISOString();
    const record: InvoiceRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      customerId: customer?.id,
      documentType: data.documentType,
      eNcf: allocated.formattedNumber,
      sequenceExpiresAt: allocated.expiresAt,
      isElectronic,
      status: isElectronic ? 'ISSUED_PENDING_DGII' : 'ACCEPTED',
      currency: data.currency,
      exchangeRate: data.exchangeRate,
      paymentType: data.paymentType,
      emitterRnc: DEFAULT_EMITTER.taxId,
      emitterLegalName: DEFAULT_EMITTER.legalName,
      buyerTaxId: customer?.taxId ?? undefined,
      buyerLegalName: customer?.legalName ?? 'Consumidor Final',
      buyerEmail: customer?.email ?? undefined,
      lines: computed.lines,
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxableBase18: computed.taxableBase18,
      taxableBase16: computed.taxableBase16,
      exemptAmount: computed.exemptAmount,
      itbis18: computed.itbis18,
      itbis16: computed.itbis16,
      taxTotal: computed.taxTotal,
      grandTotal: computed.grandTotal,
      securityCode,
      qrUrl,
      xml,
      issueDate: now,
      notes: data.notes,
      createdAt: now,
      updatedAt: now,
    };

    this.store.invoices.set(record.id, record);
    return record;
  }

  async createCreditNote(invoiceId: string, payload: unknown): Promise<InvoiceRecord> {
    const original = this.getInvoiceById(invoiceId);
    const parsed = createCreditNoteSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de Nota de Crédito inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const isElectronic = original.isElectronic;
    const creditNoteType = isElectronic ? 'E34' : 'B04';
    const allocated = await this.fiscalCompliance.allocateNextForCompany(
      original.companyId,
      creditNoteType,
    );
    const sourceLines: SalesLineInput[] =
      data.lines ??
      original.lines.map((l) => ({
        itemId: l.itemId,
        name: l.name,
        description: l.description,
        itemType: l.itemType,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountRatePercent: l.discountRatePercent,
        taxCategory: l.taxCategory,
        priceIncludesTax: false,
      }));

    const computed = this.computeLines(sourceLines, original.currency);
    const issueDate = new Date();

    let xml = '';
    let securityCode = '';
    let qrUrl = '';

    if (isElectronic) {
      xml = buildEcfXml({
        ecfType: '34',
        eNcf: allocated.formattedNumber,
        sequenceExpirationDate: new Date(`${allocated.expiresAt}T23:59:59Z`),
        issueDate,
        currency: original.currency,
        exchangeRate: original.exchangeRate,
        paymentType: original.paymentType,
        emitter: {
          taxId: original.emitterRnc,
          legalName: original.emitterLegalName,
        },
        ...(original.buyerTaxId && original.buyerLegalName
          ? {
              buyer: {
                taxId: original.buyerTaxId,
                legalName: original.buyerLegalName,
                email: original.buyerEmail,
              },
            }
          : {}),
        reference: {
          modifiedEcfNumber: original.eNcf,
          modifiedIssueDate: new Date(original.issueDate),
          modificationCode: data.modificationCode,
          reason: data.reason,
        },
        items: computed.lines.map((l) => ({
          lineNumber: l.lineNumber,
          name: l.name,
          description: l.description,
          itemType: l.itemType,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountAmount: l.discountAmount,
          taxCategory: l.taxCategory,
          taxRatePercent: l.taxRatePercent,
          taxableAmount: l.taxableAmount,
          taxAmount: l.taxAmount,
        })),
        taxableBase18: computed.taxableBase18,
        taxableBase16: computed.taxableBase16,
        exemptAmount: computed.exemptAmount,
        itbis18: computed.itbis18,
        itbis16: computed.itbis16,
        totalItbis: computed.taxTotal,
        totalAmount: computed.grandTotal,
      });

      securityCode = createHash('sha256')
        .update(xml)
        .digest('base64url')
        .slice(0, 6);

      qrUrl = buildDgiiQrUrl({
        environment: (process.env.DGII_ENV as 'precert' | 'cert' | 'prod') ?? 'precert',
        emitterRnc: original.emitterRnc,
        buyerTaxId: original.buyerTaxId,
        eNcf: allocated.formattedNumber,
        issueDate,
        grandTotal: computed.grandTotal,
        signatureDateTime: issueDate,
        securityCode,
      });
    }

    const now = issueDate.toISOString();
    const record: InvoiceRecord = {
      id: randomUUID(),
      companyId: original.companyId,
      customerId: original.customerId,
      documentType: creditNoteType,
      eNcf: allocated.formattedNumber,
      sequenceExpiresAt: allocated.expiresAt,
      isElectronic,
      status: isElectronic ? 'ISSUED_PENDING_DGII' : 'ACCEPTED',
      currency: original.currency,
      exchangeRate: original.exchangeRate,
      paymentType: original.paymentType,
      referenceInvoiceId: original.id,
      referenceENcf: original.eNcf,
      modificationCode: data.modificationCode,
      modificationReason: data.reason,
      emitterRnc: original.emitterRnc,
      emitterLegalName: original.emitterLegalName,
      buyerTaxId: original.buyerTaxId,
      buyerLegalName: original.buyerLegalName,
      buyerEmail: original.buyerEmail,
      lines: computed.lines,
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxableBase18: computed.taxableBase18,
      taxableBase16: computed.taxableBase16,
      exemptAmount: computed.exemptAmount,
      itbis18: computed.itbis18,
      itbis16: computed.itbis16,
      taxTotal: computed.taxTotal,
      grandTotal: computed.grandTotal,
      securityCode,
      qrUrl,
      xml,
      issueDate: now,
      createdAt: now,
      updatedAt: now,
    };

    this.store.invoices.set(record.id, record);
    return record;
  }

  listInvoices(companyId?: string): InvoiceRecord[] {
    const all = Array.from(this.store.invoices.values());
    return companyId ? all.filter((i) => i.companyId === companyId) : all;
  }

  getInvoiceById(id: string): InvoiceRecord {
    const found = this.store.invoices.get(id);
    if (!found) {
      throw new NotFoundException(`Factura ${id} no encontrada.`);
    }
    return found;
  }

  private computeLines(rawLines: SalesLineInput[], currency: CurrencyCode) {
    let subtotal = Money.zero(currency);
    let discountTotal = Money.zero(currency);
    let taxableBase18 = Money.zero(currency);
    let taxableBase16 = Money.zero(currency);
    let exemptAmount = Money.zero(currency);
    let itbis18 = Money.zero(currency);
    let itbis16 = Money.zero(currency);
    let taxTotal = Money.zero(currency);
    let grandTotal = Money.zero(currency);

    const lines: ComputedSalesLine[] = rawLines.map((line, index) => {
      const calc = this.taxCalculator.calculateLine({
        quantity: line.quantity,
        unitPrice: Money.from(line.unitPrice, currency),
        discountRatePercent: line.discountRatePercent ?? '0',
        taxCategory: line.taxCategory ?? 'STANDARD',
        priceIncludesTax: line.priceIncludesTax ?? false,
      });

      subtotal = subtotal.add(calc.netSubtotal);
      discountTotal = discountTotal.add(calc.discountAmount);
      taxTotal = taxTotal.add(calc.taxAmount);
      grandTotal = grandTotal.add(calc.grossTotal);

      if (line.taxCategory === 'REDUCED') {
        taxableBase16 = taxableBase16.add(calc.taxableBase);
        itbis16 = itbis16.add(calc.taxAmount);
      } else if (line.taxCategory === 'ZERO' || line.taxCategory === 'EXEMPT') {
        exemptAmount = exemptAmount.add(calc.taxableBase);
      } else {
        taxableBase18 = taxableBase18.add(calc.taxableBase);
        itbis18 = itbis18.add(calc.taxAmount);
      }

      return {
        lineNumber: index + 1,
        itemId: line.itemId,
        name: line.name,
        description: line.description,
        itemType: line.itemType ?? 'PRODUCT',
        quantity: new Decimal(line.quantity).toFixed(2),
        unitPrice: Money.from(line.unitPrice, currency).toFixed(2),
        discountRatePercent: new Decimal(line.discountRatePercent ?? '0').toFixed(2),
        discountAmount: calc.discountAmount.toFixed(2),
        taxCategory: line.taxCategory ?? 'STANDARD',
        taxRatePercent: calc.taxRatePercent.toFixed(2),
        taxableAmount: calc.taxableBase.toFixed(2),
        taxAmount: calc.taxAmount.toFixed(2),
        lineTotal: calc.grossTotal.toFixed(2),
      };
    });

    return {
      lines,
      subtotal: subtotal.toFixed(2),
      discountTotal: discountTotal.toFixed(2),
      taxableBase18: taxableBase18.toFixed(2),
      taxableBase16: taxableBase16.toFixed(2),
      exemptAmount: exemptAmount.toFixed(2),
      itbis18: itbis18.toFixed(2),
      itbis16: itbis16.toFixed(2),
      taxTotal: taxTotal.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
    };
  }
}
