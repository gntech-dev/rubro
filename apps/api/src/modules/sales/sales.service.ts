import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Money, type CurrencyCode } from '@rubro/core-domain';
import {
  validateDominicanTaxId,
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

const MEMORY_EMITTER = {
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
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const existingQuotes = await repos.quotes.listByCompany(companyId);
      const quoteNumber = `COT-${String(existingQuotes.length + 1).padStart(6, '0')}`;
      const row = await repos.quotes.createWithLines(
        {
          companyId,
          customerId: data.customerId,
          quoteNumber,
          status: 'DRAFT',
          currency: data.currency,
          validUntil: data.validUntil,
          subtotal: Number(computed.subtotal).toFixed(4),
          discountTotal: Number(computed.discountTotal).toFixed(4),
          taxTotal: Number(computed.taxTotal).toFixed(4),
          grandTotal: Number(computed.grandTotal).toFixed(4),
          notes: data.notes,
        },
        computed.lines.map((line) => ({
          lineNumber: line.lineNumber,
          itemId: line.itemId ?? null,
          name: line.name,
          description: line.description ?? null,
          itemType: line.itemType,
          quantity: Number(line.quantity).toFixed(4),
          unitPrice: Number(line.unitPrice).toFixed(4),
          discountRatePercent: Number(line.discountRatePercent).toFixed(4),
          taxCategory: line.taxCategory,
          taxAmount: Number(line.taxAmount).toFixed(4),
          lineTotal: Number(line.lineTotal).toFixed(4),
        })),
      );
      return this.mapQuoteRow(row);
    }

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

  async listQuotes(companyId?: string): Promise<QuoteRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.quotes.listByCompany(resolvedCompanyId);
      return rows.map((row) => this.mapQuoteRow(row));
    }

    const all = Array.from(this.store.quotes.values());
    return companyId ? all.filter((q) => q.companyId === companyId) : all;
  }

  async convertQuoteToInvoice(
    quoteId: string,
    documentType: 'E31' | 'E32' | 'B01' | 'B02' | 'B14' | 'B15' = 'E31',
  ): Promise<InvoiceRecord> {
    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.quotes.findById(quoteId);
      if (!row) {
        throw new NotFoundException(`Cotización ${quoteId} no encontrada.`);
      }
      const quote = this.mapQuoteRow(row);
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
      await repos.quotes.markConverted(quoteId, invoice.id);
      return invoice;
    }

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

    const resolved = await this.database.resolveCompanyId(data.companyId);
    const emitter = this.database.repositories
      ? await this.database.repositories.companies.findById(resolved)
      : MEMORY_EMITTER;
    if (!emitter || ('isActive' in emitter && (!emitter.isActive ||
      !validateDominicanTaxId(emitter.taxId).valid || emitter.legalName.trim().toLowerCase() === 'rubro demo srl')) || (customer && customer.companyId !== resolved)) {
      throw new BadRequestException('Empresa emisora o cliente inválido.');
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
        emitter: {
          taxId: emitter.taxId,
          legalName: emitter.legalName,
          tradeName: emitter.tradeName ?? undefined,
          address: 'address' in emitter ? (emitter.address ?? undefined) : undefined,
          email: 'email' in emitter ? (emitter.email ?? undefined) : undefined,
        },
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
        emitterRnc: emitter.taxId,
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
      emitterRnc: emitter.taxId,
      emitterLegalName: emitter.legalName,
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

    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const created = await repos.invoices.createWithLines(
        {
          companyId,
          customerId: customer?.id ?? null,
          emitterTaxId: emitter.taxId, emitterName: emitter.legalName,
          documentType: data.documentType,
          eNcf: allocated.formattedNumber,
          status: record.status,
          currency: data.currency,
          exchangeRate: Number(data.exchangeRate).toFixed(4),
          paymentType: data.paymentType,
          subtotal: Number(computed.subtotal).toFixed(4),
          discountTotal: Number(computed.discountTotal).toFixed(4),
          taxTotal: Number(computed.taxTotal).toFixed(4),
          grandTotal: Number(computed.grandTotal).toFixed(4),
          securityCode: securityCode || null,
          qrUrl: qrUrl || null,
          issueDate,
          notes: data.notes ?? null,
        },
        computed.lines.map((line) => ({
          lineNumber: line.lineNumber,
          itemId: line.itemId ?? null,
          name: line.name,
          description: line.description ?? null,
          itemType: line.itemType,
          quantity: Number(line.quantity).toFixed(4),
          unitPrice: Number(line.unitPrice).toFixed(4),
          discountRatePercent: Number(line.discountRatePercent).toFixed(4),
          taxCategory: line.taxCategory,
          taxableAmount: Number(line.taxableAmount).toFixed(4),
          taxAmount: Number(line.taxAmount).toFixed(4),
          lineTotal: Number(line.lineTotal).toFixed(4),
        })),
      );
      return {
        ...record,
        id: created.id,
        companyId: created.companyId,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    }

    this.store.invoices.set(record.id, record);
    return record;
  }

  async createCreditNote(invoiceId: string, payload: unknown): Promise<InvoiceRecord> {
    const original = await this.getInvoiceById(invoiceId);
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

    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(original.companyId);
      const created = await repos.invoices.createWithLines(
        {
          companyId,
          customerId: original.customerId ?? null,
          emitterTaxId: original.emitterRnc, emitterName: original.emitterLegalName,
          documentType: creditNoteType,
          eNcf: allocated.formattedNumber,
          status: record.status,
          currency: original.currency,
          exchangeRate: Number(original.exchangeRate).toFixed(4),
          paymentType: original.paymentType,
          referenceInvoiceId: original.id,
          modificationCode: data.modificationCode,
          modificationReason: data.reason,
          subtotal: Number(computed.subtotal).toFixed(4),
          discountTotal: Number(computed.discountTotal).toFixed(4),
          taxTotal: Number(computed.taxTotal).toFixed(4),
          grandTotal: Number(computed.grandTotal).toFixed(4),
          securityCode: securityCode || null,
          qrUrl: qrUrl || null,
          issueDate,
        },
        computed.lines.map((line) => ({
          lineNumber: line.lineNumber,
          itemId: line.itemId ?? null,
          name: line.name,
          description: line.description ?? null,
          itemType: line.itemType,
          quantity: Number(line.quantity).toFixed(4),
          unitPrice: Number(line.unitPrice).toFixed(4),
          discountRatePercent: Number(line.discountRatePercent).toFixed(4),
          taxCategory: line.taxCategory,
          taxableAmount: Number(line.taxableAmount).toFixed(4),
          taxAmount: Number(line.taxAmount).toFixed(4),
          lineTotal: Number(line.lineTotal).toFixed(4),
        })),
      );
      return {
        ...record,
        id: created.id,
        companyId: created.companyId,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    }

    this.store.invoices.set(record.id, record);
    return record;
  }

  async listInvoices(companyId?: string): Promise<InvoiceRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.invoices.listByCompany(resolvedCompanyId);
      const results: InvoiceRecord[] = [];
      for (const row of rows) {
        results.push(await this.hydrateInvoiceRow(row));
      }
      return results;
    }

    const all = Array.from(this.store.invoices.values());
    return companyId ? all.filter((i) => i.companyId === companyId) : all;
  }

  async getInvoiceById(id: string): Promise<InvoiceRecord> {
    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.invoices.findById(id);
      if (!row) {
        throw new NotFoundException(`Factura ${id} no encontrada.`);
      }
      return this.hydrateInvoiceRow(row);
    }

    const found = this.store.invoices.get(id);
    if (!found) {
      throw new NotFoundException(`Factura ${id} no encontrada.`);
    }
    return found;
  }

  private mapQuoteRow(row: {
    id: string;
    companyId: string;
    customerId: string;
    quoteNumber: string;
    status: QuoteRecord['status'];
    currency: CurrencyCode;
    validUntil: string | null;
    notes: string | null;
    subtotal: string;
    discountTotal: string;
    taxTotal: string;
    grandTotal: string;
    convertedInvoiceId: string | null;
    createdAt: Date;
    updatedAt: Date;
    lines: Array<{
      lineNumber: number;
      itemId: string | null;
      name: string;
      description: string | null;
      itemType: 'PRODUCT' | 'SERVICE';
      quantity: string;
      unitPrice: string;
      discountRatePercent: string;
      taxCategory: ComputedSalesLine['taxCategory'];
      taxAmount: string;
      lineTotal: string;
    }>;
  }): QuoteRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      customerId: row.customerId,
      quoteNumber: row.quoteNumber,
      status: row.status,
      currency: row.currency,
      validUntil: row.validUntil ?? undefined,
      notes: row.notes ?? undefined,
      subtotal: Number(row.subtotal).toFixed(2),
      discountTotal: Number(row.discountTotal).toFixed(2),
      taxTotal: Number(row.taxTotal).toFixed(2),
      grandTotal: Number(row.grandTotal).toFixed(2),
      convertedInvoiceId: row.convertedInvoiceId ?? undefined,
      lines: row.lines.map((l) => ({
        lineNumber: l.lineNumber,
        itemId: l.itemId ?? undefined,
        name: l.name,
        description: l.description ?? undefined,
        itemType: l.itemType,
        quantity: Number(l.quantity).toFixed(2),
        unitPrice: Number(l.unitPrice).toFixed(2),
        discountRatePercent: Number(l.discountRatePercent).toFixed(2),
        discountAmount: '0.00',
        taxCategory: l.taxCategory,
        taxRatePercent:
          l.taxCategory === 'STANDARD' ? '18.00' : l.taxCategory === 'REDUCED' ? '16.00' : '0.00',
        taxableAmount: Number(l.lineTotal).toFixed(2),
        taxAmount: Number(l.taxAmount).toFixed(2),
        lineTotal: Number(l.lineTotal).toFixed(2),
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async hydrateInvoiceRow(row: {
    id: string;
    companyId: string;
    customerId: string | null;
    documentType: string;
    eNcf: string;
    status: string;
    currency: CurrencyCode;
    exchangeRate: string;
    paymentType: string;
    referenceInvoiceId: string | null;
    modificationCode: string | null;
    modificationReason: string | null;
    subtotal: string;
    discountTotal: string;
    taxTotal: string;
    grandTotal: string;
    emitterTaxId?: string | null;
    emitterName?: string | null;
    securityCode: string | null;
    qrUrl: string | null;
    issueDate: Date;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
    lines: Array<{
      lineNumber: number;
      itemId: string | null;
      name: string;
      description: string | null;
      itemType: 'PRODUCT' | 'SERVICE';
      quantity: string;
      unitPrice: string;
      discountRatePercent: string;
      taxCategory: ComputedSalesLine['taxCategory'];
      taxableAmount: string;
      taxAmount: string;
      lineTotal: string;
    }>;
  }): Promise<InvoiceRecord> {
    const repos = this.database.repositories!;
    const company = await repos.companies.findById(row.companyId);
    if (!company) throw new NotFoundException('Empresa emisora no encontrada.');
    const customer = row.customerId ? await repos.customers.findByIdAny(row.customerId) : null;

    let taxableBase18 = new Decimal(0);
    let taxableBase16 = new Decimal(0);
    let exemptAmount = new Decimal(0);
    let itbis18 = new Decimal(0);
    let itbis16 = new Decimal(0);

    const lines: ComputedSalesLine[] = row.lines.map((l) => {
      const taxable = new Decimal(l.taxableAmount);
      const tax = new Decimal(l.taxAmount);
      if (l.taxCategory === 'REDUCED') {
        taxableBase16 = taxableBase16.add(taxable);
        itbis16 = itbis16.add(tax);
      } else if (l.taxCategory === 'ZERO' || l.taxCategory === 'EXEMPT') {
        exemptAmount = exemptAmount.add(taxable);
      } else {
        taxableBase18 = taxableBase18.add(taxable);
        itbis18 = itbis18.add(tax);
      }
      return {
        lineNumber: l.lineNumber,
        itemId: l.itemId ?? undefined,
        name: l.name,
        description: l.description ?? undefined,
        itemType: l.itemType,
        quantity: new Decimal(l.quantity).toFixed(2),
        unitPrice: new Decimal(l.unitPrice).toFixed(2),
        discountRatePercent: new Decimal(l.discountRatePercent).toFixed(2),
        discountAmount: '0.00',
        taxCategory: l.taxCategory,
        taxRatePercent:
          l.taxCategory === 'STANDARD' ? '18.00' : l.taxCategory === 'REDUCED' ? '16.00' : '0.00',
        taxableAmount: taxable.toFixed(2),
        taxAmount: tax.toFixed(2),
        lineTotal: new Decimal(l.lineTotal).toFixed(2),
      };
    });

    const docType = row.documentType as InvoiceRecord['documentType'];
    return {
      id: row.id,
      companyId: row.companyId,
      customerId: row.customerId ?? undefined,
      documentType: docType,
      eNcf: row.eNcf,
      isElectronic: docType.startsWith('E'),
      status: (row.status as InvoiceRecord['status']) ?? 'ISSUED_PENDING_DGII',
      currency: row.currency,
      exchangeRate: new Decimal(row.exchangeRate).toFixed(4),
      paymentType: (row.paymentType as InvoiceRecord['paymentType']) ?? '1',
      referenceInvoiceId: row.referenceInvoiceId ?? undefined,
      modificationCode: (row.modificationCode as InvoiceRecord['modificationCode']) ?? undefined,
      modificationReason: row.modificationReason ?? undefined,
      emitterRnc: row.emitterTaxId ?? company.taxId,
      emitterLegalName: row.emitterName ?? company.legalName,
      buyerTaxId: customer?.taxId ?? undefined,
      buyerLegalName: customer?.legalName ?? 'Consumidor Final',
      buyerEmail: customer?.email ?? undefined,
      lines,
      subtotal: new Decimal(row.subtotal).toFixed(2),
      discountTotal: new Decimal(row.discountTotal).toFixed(2),
      taxableBase18: taxableBase18.toFixed(2),
      taxableBase16: taxableBase16.toFixed(2),
      exemptAmount: exemptAmount.toFixed(2),
      itbis18: itbis18.toFixed(2),
      itbis16: itbis16.toFixed(2),
      taxTotal: new Decimal(row.taxTotal).toFixed(2),
      grandTotal: new Decimal(row.grandTotal).toFixed(2),
      securityCode: row.securityCode ?? '',
      qrUrl: row.qrUrl ?? '',
      xml: '',
      issueDate: row.issueDate.toISOString(),
      notes: row.notes ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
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
