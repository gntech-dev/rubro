import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  buildEcfXml,
  buildIr17DraftSummary,
  buildIt1DraftSummary,
  generateFormat606,
  generateFormat607,
  generateFormat608,
  generateFormat609,
  type Format606Record,
  type Format607Record,
} from '@rubro/locale-do';
import {
  dgiiReportQuerySchema,
  issueSpecialEcfSchema,
  recordForeignPaymentSchema,
  voidFiscalDocumentSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { Phase1StoreService } from '../store/phase1-store.service';
import { Phase2StoreService } from '../store/phase2-store.service';
import {
  Phase3StoreService,
  type FiscalVoidRecord,
  type ForeignPaymentRecord,
  type SpecialFiscalDocumentRecord,
} from '../store/phase3-store.service';
import { FiscalComplianceService } from './fiscal-compliance.service';

function toIsoDate(value: Date | string): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function matchesPeriod(value: Date | string, periodYYYYMM: string): boolean {
  return toIsoDate(value).slice(0, 7).replace('-', '') === periodYYYYMM;
}

function getItbisRate(category: 'STANDARD' | 'REDUCED' | 'ZERO' | 'EXEMPT'): Decimal {
  switch (category) {
    case 'STANDARD':
      return new Decimal('18');
    case 'REDUCED':
      return new Decimal('16');
    case 'ZERO':
    case 'EXEMPT':
      return new Decimal('0');
  }
}

@Injectable()
export class FiscalReportsService {
  constructor(
    @Inject(Phase1StoreService)
    private readonly phase1Store: Phase1StoreService,
    @Inject(Phase2StoreService)
    private readonly phase2Store: Phase2StoreService,
    @Inject(Phase3StoreService)
    private readonly phase3Store: Phase3StoreService,
    @Inject(FiscalComplianceService)
    private readonly fiscalCompliance: FiscalComplianceService,
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

  async issueSpecialEcf(rawBody: unknown): Promise<SpecialFiscalDocumentRecord> {
    const parsed = issueSpecialEcfSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Comprobante especial inválido',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const allocated = await this.fiscalCompliance.allocateNextForCompany(
      data.companyId,
      data.documentType,
    );
    const issueDateObj = data.issueDate ? new Date(`${data.issueDate.slice(0, 10)}T12:00:00Z`) : new Date();
    const issueDateIso = issueDateObj.toISOString().slice(0, 10);

    const supplier = data.supplierId ? this.phase2Store.suppliers.get(data.supplierId) : undefined;
    const vendorName = data.vendorName ?? supplier?.legalName ?? (data.documentType === 'E43' ? 'Gastos Menores' : 'Proveedor Informal');
    const vendorTaxId = data.vendorTaxId ?? supplier?.taxId;

    let subtotal = new Decimal(0);
    let taxableBase18 = new Decimal(0);
    let taxableBase16 = new Decimal(0);
    let exemptAmount = new Decimal(0);
    let itbis18 = new Decimal(0);
    let itbis16 = new Decimal(0);

    const xmlItems = data.lines.map((line, index) => {
      const qty = new Decimal(line.quantity);
      const unitCost = new Decimal(line.unitCost);
      const base = qty.times(unitCost).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const rate = getItbisRate(line.taxCategory);
      const tax = base.times(rate).dividedBy(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

      subtotal = subtotal.plus(base);
      if (line.taxCategory === 'STANDARD') {
        taxableBase18 = taxableBase18.plus(base);
        itbis18 = itbis18.plus(tax);
      } else if (line.taxCategory === 'REDUCED') {
        taxableBase16 = taxableBase16.plus(base);
        itbis16 = itbis16.plus(tax);
      } else {
        exemptAmount = exemptAmount.plus(base);
      }

      return {
        lineNumber: index + 1,
        name: line.description,
        itemType: 'SERVICE' as const,
        quantity: qty.toFixed(2),
        unitPrice: unitCost.toFixed(2),
        taxCategory: line.taxCategory,
        taxRatePercent: rate.toFixed(2),
        taxableAmount: base.toFixed(2),
        taxAmount: tax.toFixed(2),
      };
    });

    const itbisTotal = itbis18.plus(itbis16);
    const itbisRetPercent = new Decimal(
      data.itbisRetentionPercent ?? supplier?.defaultItbisRetentionPercent ?? '0',
    );
    const isrRetPercent = new Decimal(
      data.isrRetentionPercent ?? supplier?.defaultIsrRetentionPercent ?? '0',
    );

    const itbisRetained = itbisTotal
      .times(itbisRetPercent)
      .dividedBy(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const isrRetained = subtotal
      .times(isrRetPercent)
      .dividedBy(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const grandTotal = subtotal.plus(itbisTotal);
    const netPayable = grandTotal.minus(itbisRetained).minus(isrRetained);

    const emitterRnc = process.env.RUBRO_DEFAULT_COMPANY_RNC ?? '130123456';
    const xmlPayload = buildEcfXml({
      ecfType: data.documentType === 'E41' ? '41' : '43',
      eNcf: allocated.formattedNumber,
      sequenceExpirationDate: new Date(`${allocated.expiresAt}T12:00:00Z`),
      issueDate: issueDateObj,
      currency: data.currency,
      exchangeRate: data.exchangeRate,
      emitter: {
        taxId: emitterRnc,
        legalName: 'Rubro Demo SRL',
      },
      buyer: vendorTaxId
        ? {
            taxId: vendorTaxId,
            legalName: vendorName,
          }
        : undefined,
      items: xmlItems,
      taxableBase18: taxableBase18.toFixed(2),
      taxableBase16: taxableBase16.toFixed(2),
      exemptAmount: exemptAmount.toFixed(2),
      itbis18: itbis18.toFixed(2),
      itbis16: itbis16.toFixed(2),
      totalItbis: itbisTotal.toFixed(2),
      totalAmount: grandTotal.toFixed(2),
    });

    const record: SpecialFiscalDocumentRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      documentType: data.documentType,
      eNcf: allocated.formattedNumber,
      expenseType606: data.expenseType606,
      supplierId: data.supplierId,
      vendorName,
      vendorTaxId,
      currency: data.currency,
      exchangeRate: new Decimal(data.exchangeRate).toFixed(4),
      subtotal: subtotal.toFixed(4),
      itbisTotal: itbisTotal.toFixed(4),
      itbisRetained: itbisRetained.toFixed(4),
      isrRetained: isrRetained.toFixed(4),
      grandTotal: grandTotal.toFixed(4),
      netPayable: netPayable.toFixed(4),
      xmlPayload,
      issueDate: issueDateIso,
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };

    this.phase3Store.specialFiscalDocs.set(record.id, record);
    return record;
  }

  listSpecialEcf(companyId?: string): SpecialFiscalDocumentRecord[] {
    const all = Array.from(this.phase3Store.specialFiscalDocs.values());
    return companyId ? all.filter((d) => d.companyId === companyId) : all;
  }

  recordVoid(rawBody: unknown): FiscalVoidRecord {
    const parsed = voidFiscalDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Registro de anulación inválido',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const record: FiscalVoidRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      documentType: data.documentType.toUpperCase(),
      ncf: data.ncf.toUpperCase(),
      voidDate: data.voidDate.slice(0, 10),
      voidReasonCode: data.voidReasonCode,
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };

    this.phase3Store.fiscalVoids.set(record.id, record);
    return record;
  }

  recordForeignPayment(rawBody: unknown): ForeignPaymentRecord {
    const parsed = recordForeignPaymentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Registro de pago al exterior inválido',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const rate = data.currency === 'DOP' ? new Decimal(1) : new Decimal(data.exchangeRate);
    const gross = new Decimal(data.grossAmount);
    const grossDop = gross.times(rate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const isrRate = new Decimal(data.isrRetentionRatePercent);
    const isrRetainedDop = grossDop
      .times(isrRate)
      .dividedBy(100)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const netAmountDop = grossDop.minus(isrRetainedDop).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    const record: ForeignPaymentRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      supplierId: data.supplierId,
      beneficiaryName: data.beneficiaryName,
      beneficiaryTaxId: data.beneficiaryTaxId,
      countryIso3: data.countryIso3.toUpperCase(),
      serviceType: data.serviceType,
      paymentDate: data.paymentDate.slice(0, 10),
      currency: data.currency,
      exchangeRate: rate.toFixed(4),
      grossAmount: gross.toFixed(4),
      grossAmountDop: grossDop.toFixed(4),
      isrRetentionRatePercent: isrRate.toFixed(4),
      isrRetainedDop: isrRetainedDop.toFixed(4),
      netAmountDop: netAmountDop.toFixed(4),
      e47Number: data.e47Number?.toUpperCase(),
      createdAt: new Date().toISOString(),
    };

    this.phase3Store.foreignPayments.set(record.id, record);
    return record;
  }

  async getReport606(companyId: string, period: string, companyTaxId?: string) {
    this.validateReportQuery(companyId, period);
    const { companyId: resolvedId, rnc } = await this.resolveCompanyInfo(companyId, companyTaxId);

    const billRecords: Format606Record[] = (await this.phase2Store.readBills(resolvedId))
      .filter(({ bill: b }) => b.status !== 'CANCELLED' && matchesPeriod(b.issueDate, period))
      .map(({ bill, supplier }) => {
        return {
          supplierTaxId: supplier?.taxId,
          expenseType: '09',
          ncf: bill.vendorFiscalSequence ?? 'E310000000000',
          invoiceDate: bill.issueDate,
          goodsAmount: bill.subtotal,
          itbisBilled: bill.taxTotal,
          itbisRetained: bill.itbisRetained,
          isrRetained: bill.isrRetained,
        };
      });

    const specialRecords: Format606Record[] = Array.from(
      this.phase3Store.specialFiscalDocs.values(),
    )
      .filter(
        (d) =>
          (d.companyId === companyId || d.companyId === resolvedId) &&
          matchesPeriod(d.issueDate, period),
      )
      .map((doc) => ({
        supplierTaxId: doc.vendorTaxId,
        expenseType: doc.expenseType606,
        ncf: doc.eNcf,
        invoiceDate: doc.issueDate,
        servicesAmount: doc.subtotal,
        itbisBilled: doc.itbisTotal,
        itbisRetained: doc.itbisRetained,
        isrRetained: doc.isrRetained,
      }));

    return generateFormat606({
      companyTaxId: rnc,
      periodYYYYMM: period,
      records: [...billRecords, ...specialRecords],
    });
  }

  async getReport607(
    companyId: string,
    period: string,
    companyTaxId?: string,
    includeEcfOverride = false,
  ) {
    this.validateReportQuery(companyId, period);
    const { companyId: resolvedId, rnc } = await this.resolveCompanyInfo(companyId, companyTaxId);

    const repos = this.database.repositories;
    let records: Format607Record[];
    if (repos) {
      const [persistedInvoices, persistedCustomers] = await Promise.all([
        repos.invoices.listByCompany(resolvedId),
        repos.customers.listByCompany(resolvedId),
      ]);
      const customerTaxMap = new Map<string, string | null>();
      for (const c of persistedCustomers) {
        customerTaxMap.set(c.id, c.taxId);
      }
      const invoiceNcfMap = new Map<string, string>();
      for (const inv of persistedInvoices) {
        invoiceNcfMap.set(inv.id, inv.eNcf);
      }
      records = persistedInvoices
        .filter((inv) => inv.status !== 'VOIDED' && matchesPeriod(inv.issueDate, period))
        .map((inv) => ({
          customerTaxId: inv.customerId ? (customerTaxMap.get(inv.customerId) ?? undefined) : undefined,
          ncf: inv.eNcf,
          modifiedNcf: inv.referenceInvoiceId ? invoiceNcfMap.get(inv.referenceInvoiceId) : undefined,
          invoiceDate: toIsoDate(inv.issueDate),
          invoicedAmount: inv.subtotal,
          itbisBilled: inv.taxTotal,
        }));
    } else {
      records = Array.from(this.phase1Store.invoices.values())
        .filter(
          (inv) =>
            (inv.companyId === companyId || inv.companyId === resolvedId) &&
            inv.status !== 'VOIDED' &&
            matchesPeriod(inv.issueDate, period),
        )
        .map((inv) => ({
          customerTaxId: inv.buyerTaxId,
          ncf: inv.eNcf,
          modifiedNcf: inv.referenceENcf,
          invoiceDate: inv.issueDate,
          invoicedAmount: inv.subtotal,
          itbisBilled: inv.taxTotal,
        }));
    }

    return generateFormat607({
      companyTaxId: rnc,
      periodYYYYMM: period,
      records,
      includeEcfOverride,
    });
  }

  async getReport608(companyId: string, period: string, companyTaxId?: string) {
    this.validateReportQuery(companyId, period);
    const { companyId: resolvedId, rnc } = await this.resolveCompanyInfo(companyId, companyTaxId);

    const manualVoids = Array.from(this.phase3Store.fiscalVoids.values())
      .filter(
        (v) =>
          (v.companyId === companyId || v.companyId === resolvedId) &&
          matchesPeriod(v.voidDate, period),
      )
      .map((v) => ({
        ncf: v.ncf,
        voidDate: v.voidDate,
        voidReasonCode: v.voidReasonCode,
      }));

    const seenNcf = new Set(manualVoids.map((v) => v.ncf));
    const repos = this.database.repositories;
    const invoiceVoids = repos
      ? (await repos.invoices.listByCompany(resolvedId))
          .filter(
            (inv) =>
              inv.status === 'VOIDED' &&
              !seenNcf.has(inv.eNcf) &&
              matchesPeriod(inv.issueDate, period),
          )
          .map((inv) => ({
            ncf: inv.eNcf,
            voidDate: toIsoDate(inv.issueDate),
            voidReasonCode: '02' as const,
          }))
      : [];

    return generateFormat608({
      companyTaxId: rnc,
      periodYYYYMM: period,
      records: [...manualVoids, ...invoiceVoids],
    });
  }

  getReport609(companyId: string, period: string, companyTaxId?: string) {
    this.validateReportQuery(companyId, period);
    const rnc = this.resolveCompanyTaxId(companyTaxId);

    const records = Array.from(this.phase3Store.foreignPayments.values())
      .filter((fp) => fp.companyId === companyId && matchesPeriod(fp.paymentDate, period))
      .map((fp) => ({
        beneficiaryName: fp.beneficiaryName,
        beneficiaryTaxId: fp.beneficiaryTaxId,
        countryIso3: fp.countryIso3,
        serviceType: fp.serviceType,
        paymentDate: fp.paymentDate,
        grossAmountDop: fp.grossAmountDop,
        isrRetainedDop: fp.isrRetainedDop,
        e47Number: fp.e47Number,
      }));

    return generateFormat609({
      companyTaxId: rnc,
      periodYYYYMM: period,
      records,
    });
  }

  async getTaxDrafts(companyId: string, period: string) {
    this.validateReportQuery(companyId, period);
    const { companyId: resolvedId } = await this.resolveCompanyInfo(companyId);

    let taxable18 = new Decimal(0);
    let taxable16 = new Decimal(0);
    let exemptOps = new Decimal(0);
    let itbisCollected = new Decimal(0);

    const repos = this.database.repositories;
    if (repos) {
      const persistedInvoices = await repos.invoices.listByCompany(resolvedId);
      for (const inv of persistedInvoices) {
        if (inv.status === 'VOIDED' || !matchesPeriod(inv.issueDate, period)) continue;
        const rate = new Decimal(inv.exchangeRate ?? '1');
        const sign = inv.documentType === 'E34' || inv.documentType === 'B04' ? -1 : 1;

        for (const line of inv.lines ?? []) {
          const lineBase = new Decimal(line.taxableAmount ?? '0').times(rate).times(sign);
          if (line.taxCategory === 'STANDARD') {
            taxable18 = taxable18.plus(lineBase);
          } else if (line.taxCategory === 'REDUCED') {
            taxable16 = taxable16.plus(lineBase);
          } else {
            exemptOps = exemptOps.plus(lineBase);
          }
        }
        itbisCollected = itbisCollected.plus(new Decimal(inv.taxTotal ?? '0').times(rate).times(sign));
      }
    } else {
      for (const inv of this.phase1Store.invoices.values()) {
        if (inv.companyId !== companyId && inv.companyId !== resolvedId) continue;
        if (inv.status === 'VOIDED' || !matchesPeriod(inv.issueDate, period)) continue;
        const rate = new Decimal(inv.exchangeRate);
        const sign = inv.documentType === 'E34' ? -1 : 1;

        taxable18 = taxable18.plus(new Decimal(inv.taxableBase18).times(rate).times(sign));
        taxable16 = taxable16.plus(new Decimal(inv.taxableBase16).times(rate).times(sign));
        exemptOps = exemptOps.plus(new Decimal(inv.exemptAmount).times(rate).times(sign));
        itbisCollected = itbisCollected.plus(new Decimal(inv.taxTotal).times(rate).times(sign));
      }
    }

    const r606 = await this.getReport606(resolvedId, period);
    const r609 = this.getReport609(companyId, period);

    const it1 = buildIt1DraftSummary({
      period,
      taxable18Dop: taxable18,
      taxable16Dop: taxable16,
      exemptOperationsDop: exemptOps,
      itbisCollectedDop: itbisCollected,
      itbisPaidDeductibleDop: r606.totals.itbisToAdvanceTotal,
      itbisRetainedFromThirdPartiesDop: r606.totals.itbisRetainedTotal,
    });

    const ir17 = buildIr17DraftSummary({
      period,
      isrRetainedServices2PercentDop: '0.00',
      isrRetainedFees10PercentDop: r606.totals.isrRetainedTotal,
      isrRetainedForeign27PercentDop: r609.totals.isrRetainedDop,
    });

    return {
      period,
      it1,
      ir17,
    };
  }

  private async resolveCompanyInfo(
    companyId: string,
    explicitTaxId?: string,
  ): Promise<{ companyId: string; rnc: string }> {
    const repos = this.database.repositories;
    if (!repos) {
      return { companyId, rnc: this.resolveCompanyTaxId(explicitTaxId) };
    }
    const resolvedId = await this.database.resolveCompanyId(companyId);
    if (explicitTaxId && explicitTaxId.trim().length > 0) {
      return { companyId: resolvedId, rnc: explicitTaxId.trim() };
    }
    try {
      const company = await repos.companies.findById(resolvedId);
      if (company?.taxId) {
        return { companyId: resolvedId, rnc: company.taxId };
      }
    } catch {
      // Fallback below if lookup fails
    }
    return { companyId: resolvedId, rnc: this.resolveCompanyTaxId(explicitTaxId) };
  }

  private validateReportQuery(companyId: string, period: string) {
    const parsed = dgiiReportQuerySchema.safeParse({ companyId, period });
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Parámetros de reporte inválidos',
        issues: parsed.error.issues,
      });
    }
  }

  private resolveCompanyTaxId(explicit?: string): string {
    if (explicit && explicit.trim().length > 0) {
      return explicit.trim();
    }
    return process.env.RUBRO_DEFAULT_COMPANY_RNC ?? '130123456';
  }
}
