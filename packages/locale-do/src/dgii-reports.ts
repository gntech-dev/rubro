import Decimal from 'decimal.js';
import { normalizeDominicanId } from './tax-id.js';

const ReportDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export const DGII_VOID_REASONS = {
  '01': 'Deterioro de Factura Pre-impresa',
  '02': 'Errores de Impresión (Factura Pre-impresa)',
  '03': 'Impresión Defectuosa',
  '04': 'Corrección de la Información',
  '05': 'Cambio de Productos',
  '06': 'Devolución de Productos',
  '07': 'Omisión de Productos',
  '08': 'Errores en Secuencia de NCF',
  '09': 'Por Cese de Operaciones',
  '10': 'Pérdida o Hurto de Talonarios',
} as const;

export type DgiiVoidReasonCode = keyof typeof DGII_VOID_REASONS;

export const DGII_EXPENSE_TYPES_606 = {
  '01': 'Gastos de Personal',
  '02': 'Gastos por Trabajos, Suministros y Servicios',
  '03': 'Arrendamientos',
  '04': 'Gastos de Activos Fijos',
  '05': 'Gastos de Representación',
  '06': 'Otras Deducciones Admitidas',
  '07': 'Gastos Financieros',
  '08': 'Gastos Extraordinarios',
  '09': 'Compras y Gastos que forman parte del Costo de Venta',
  '10': 'Adquisiciones de Activos',
  '11': 'Gastos de Seguros',
} as const;

export type DgiiExpenseType606 = keyof typeof DGII_EXPENSE_TYPES_606;

export type DgiiIdType = '1' | '2' | '3'; // 1=RNC, 2=Cédula, 3=Pasaporte

function fmt2(value: Decimal.Value | undefined): string {
  return new ReportDecimal(value ?? 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

function fmtDateYYYYMMDD(value: Date | string): string {
  if (typeof value === 'string') {
    const digits = value.replace(/\D/g, '');
    if (digits.length >= 8) {
      return digits.slice(0, 8);
    }
  }
  const d = value instanceof Date ? value : new Date(value);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function inferDgiiIdType(rawTaxId?: string): { taxId: string; idType: DgiiIdType } {
  const normalized = normalizeDominicanId(rawTaxId ?? '');
  if (normalized.length === 9) {
    return { taxId: normalized, idType: '1' };
  }
  if (normalized.length === 11) {
    return { taxId: normalized, idType: '2' };
  }
  return { taxId: (rawTaxId ?? '').trim(), idType: '3' };
}

export interface Format606Record {
  supplierTaxId?: string;
  expenseType: DgiiExpenseType606;
  ncf: string;
  modifiedNcf?: string;
  invoiceDate: Date | string;
  paymentDate?: Date | string;
  servicesAmount?: Decimal.Value;
  goodsAmount?: Decimal.Value;
  itbisBilled?: Decimal.Value;
  itbisRetained?: Decimal.Value;
  itbisSubjectToProportionality?: Decimal.Value;
  itbisCarriedToCost?: Decimal.Value;
  itbisToAdvance?: Decimal.Value;
  itbisPerceivedInPurchases?: Decimal.Value;
  isrRetentionType?: string;
  isrRetained?: Decimal.Value;
  isrPerceivedInPurchases?: Decimal.Value;
  selectiveConsumptionTax?: Decimal.Value;
  otherTaxes?: Decimal.Value;
  legalTipAmount?: Decimal.Value;
  paymentMethodCode?: '01' | '02' | '03' | '04' | '05' | '06' | '07';
}

export interface Format606Result {
  format: '606';
  period: string;
  recordCount: number;
  headerLine: string;
  lines: string[];
  txtContent: string;
  totals: {
    servicesTotal: string;
    goodsTotal: string;
    billedTotal: string;
    itbisBilledTotal: string;
    itbisRetainedTotal: string;
    itbisCarriedToCostTotal: string;
    itbisToAdvanceTotal: string;
    isrRetainedTotal: string;
  };
}

/**
 * Genera el Formato 606 (Compras de Bienes y Servicios) pipe-delimited con 23 columnas
 * compatibles con el Pre-Validador de la DGII.
 */
export function generateFormat606(input: {
  companyTaxId: string;
  periodYYYYMM: string;
  records: Format606Record[];
}): Format606Result {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  let servicesTotal = new ReportDecimal(0);
  let goodsTotal = new ReportDecimal(0);
  let billedTotal = new ReportDecimal(0);
  let itbisBilledTotal = new ReportDecimal(0);
  let itbisRetainedTotal = new ReportDecimal(0);
  let itbisCarriedToCostTotal = new ReportDecimal(0);
  let itbisToAdvanceTotal = new ReportDecimal(0);
  let isrRetainedTotal = new ReportDecimal(0);

  const lines = input.records.map((rec) => {
    const { taxId, idType } = inferDgiiIdType(rec.supplierTaxId);
    const services = new ReportDecimal(rec.servicesAmount ?? 0);
    const goods = new ReportDecimal(rec.goodsAmount ?? 0);
    const rowTotal = services.plus(goods);
    const itbisBilled = new ReportDecimal(rec.itbisBilled ?? 0);
    const itbisRetained = new ReportDecimal(rec.itbisRetained ?? 0);
    const itbisToCost = new ReportDecimal(rec.itbisCarriedToCost ?? 0);
    const itbisAdvance = new ReportDecimal(
      rec.itbisToAdvance ?? ReportDecimal.max(0, itbisBilled.minus(itbisToCost)),
    );
    const isrRetained = new ReportDecimal(rec.isrRetained ?? 0);

    servicesTotal = servicesTotal.plus(services);
    goodsTotal = goodsTotal.plus(goods);
    billedTotal = billedTotal.plus(rowTotal);
    itbisBilledTotal = itbisBilledTotal.plus(itbisBilled);
    itbisRetainedTotal = itbisRetainedTotal.plus(itbisRetained);
    itbisCarriedToCostTotal = itbisCarriedToCostTotal.plus(itbisToCost);
    itbisToAdvanceTotal = itbisToAdvanceTotal.plus(itbisAdvance);
    isrRetainedTotal = isrRetainedTotal.plus(isrRetained);

    const invDate = fmtDateYYYYMMDD(rec.invoiceDate);
    const payDate = rec.paymentDate ? fmtDateYYYYMMDD(rec.paymentDate) : '';

    const columns = [
      taxId,
      idType,
      rec.expenseType,
      rec.ncf.trim().toUpperCase(),
      (rec.modifiedNcf ?? '').trim().toUpperCase(),
      invDate.slice(0, 6),
      invDate.slice(6, 8),
      payDate ? payDate.slice(0, 6) : '',
      payDate ? payDate.slice(6, 8) : '',
      fmt2(services),
      fmt2(goods),
      fmt2(rowTotal),
      fmt2(itbisBilled),
      fmt2(itbisRetained),
      fmt2(rec.itbisSubjectToProportionality),
      fmt2(itbisToCost),
      fmt2(itbisAdvance),
      fmt2(rec.itbisPerceivedInPurchases),
      rec.isrRetentionType ?? '',
      fmt2(isrRetained),
      fmt2(rec.isrPerceivedInPurchases),
      fmt2(rec.selectiveConsumptionTax),
      fmt2(rec.otherTaxes),
    ];

    return columns.join('|');
  });

  const headerLine = `606|${companyRnc}|${input.periodYYYYMM}|${lines.length}`;
  return {
    format: '606',
    period: input.periodYYYYMM,
    recordCount: lines.length,
    headerLine,
    lines,
    txtContent: [headerLine, ...lines].join('\n'),
    totals: {
      servicesTotal: fmt2(servicesTotal),
      goodsTotal: fmt2(goodsTotal),
      billedTotal: fmt2(billedTotal),
      itbisBilledTotal: fmt2(itbisBilledTotal),
      itbisRetainedTotal: fmt2(itbisRetainedTotal),
      itbisCarriedToCostTotal: fmt2(itbisCarriedToCostTotal),
      itbisToAdvanceTotal: fmt2(itbisToAdvanceTotal),
      isrRetainedTotal: fmt2(isrRetainedTotal),
    },
  };
}

export interface Format607Record {
  customerTaxId?: string;
  ncf: string;
  modifiedNcf?: string;
  incomeType?: '01' | '02' | '03' | '04' | '05' | '06';
  invoiceDate: Date | string;
  withholdingDate?: Date | string;
  invoicedAmount: Decimal.Value;
  itbisBilled: Decimal.Value;
  itbisRetainedByThirdParties?: Decimal.Value;
  itbisPerceived?: Decimal.Value;
  isrRetainedByThirdParties?: Decimal.Value;
  isrPerceived?: Decimal.Value;
  selectiveConsumptionTax?: Decimal.Value;
  otherTaxes?: Decimal.Value;
  legalTipAmount?: Decimal.Value;
  cashAmount?: Decimal.Value;
  bankTransferAmount?: Decimal.Value;
  cardAmount?: Decimal.Value;
  creditAmount?: Decimal.Value;
}

export interface Format607Result {
  format: '607';
  period: string;
  recordCount: number;
  excludedEcfCount: number;
  headerLine: string;
  lines: string[];
  txtContent: string;
  totals: {
    invoicedTotal: string;
    itbisBilledTotal: string;
    itbisRetainedTotal: string;
    isrRetainedTotal: string;
  };
}

/**
 * Genera el Formato 607 (Ventas de Bienes y Servicios) para comprobantes serie B.
 * Los e-CF (serie E*) se excluyen por defecto porque la Ley 32-23 exime reportarlos en 607.
 */
export function generateFormat607(input: {
  companyTaxId: string;
  periodYYYYMM: string;
  records: Format607Record[];
  includeEcfOverride?: boolean;
}): Format607Result {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  let excludedEcfCount = 0;
  let invoicedTotal = new ReportDecimal(0);
  let itbisBilledTotal = new ReportDecimal(0);
  let itbisRetainedTotal = new ReportDecimal(0);
  let isrRetainedTotal = new ReportDecimal(0);

  const eligible = input.records.filter((rec) => {
    const isEcf = rec.ncf.trim().toUpperCase().startsWith('E');
    if (isEcf && !input.includeEcfOverride) {
      excludedEcfCount += 1;
      return false;
    }
    return true;
  });

  const lines = eligible.map((rec) => {
    const { taxId, idType } = rec.customerTaxId
      ? inferDgiiIdType(rec.customerTaxId)
      : { taxId: '', idType: '' };
    const amount = new ReportDecimal(rec.invoicedAmount);
    const itbis = new ReportDecimal(rec.itbisBilled);
    const itbisRet = new ReportDecimal(rec.itbisRetainedByThirdParties ?? 0);
    const isrRet = new ReportDecimal(rec.isrRetainedByThirdParties ?? 0);

    invoicedTotal = invoicedTotal.plus(amount);
    itbisBilledTotal = itbisBilledTotal.plus(itbis);
    itbisRetainedTotal = itbisRetainedTotal.plus(itbisRet);
    isrRetainedTotal = isrRetainedTotal.plus(isrRet);

    return [
      taxId,
      idType,
      rec.ncf.trim().toUpperCase(),
      (rec.modifiedNcf ?? '').trim().toUpperCase(),
      rec.incomeType ?? '01',
      fmtDateYYYYMMDD(rec.invoiceDate),
      rec.withholdingDate ? fmtDateYYYYMMDD(rec.withholdingDate) : '',
      fmt2(amount),
      fmt2(itbis),
      fmt2(itbisRet),
      fmt2(rec.itbisPerceived),
      fmt2(isrRet),
      fmt2(rec.isrPerceived),
      fmt2(rec.selectiveConsumptionTax),
      fmt2(rec.otherTaxes),
      fmt2(rec.legalTipAmount),
      fmt2(rec.cashAmount),
      fmt2(rec.bankTransferAmount),
      fmt2(rec.cardAmount),
      fmt2(rec.creditAmount),
    ].join('|');
  });

  const headerLine = `607|${companyRnc}|${input.periodYYYYMM}|${lines.length}`;
  return {
    format: '607',
    period: input.periodYYYYMM,
    recordCount: lines.length,
    excludedEcfCount,
    headerLine,
    lines,
    txtContent: [headerLine, ...lines].join('\n'),
    totals: {
      invoicedTotal: fmt2(invoicedTotal),
      itbisBilledTotal: fmt2(itbisBilledTotal),
      itbisRetainedTotal: fmt2(itbisRetainedTotal),
      isrRetainedTotal: fmt2(isrRetainedTotal),
    },
  };
}

export interface Format608Record {
  ncf: string;
  voidDate: Date | string;
  voidReasonCode: DgiiVoidReasonCode;
}

export interface Format608Result {
  format: '608';
  period: string;
  recordCount: number;
  headerLine: string;
  lines: string[];
  txtContent: string;
}

/**
 * Genera el Formato 608 (Comprobantes Fiscales Anulados).
 */
export function generateFormat608(input: {
  companyTaxId: string;
  periodYYYYMM: string;
  records: Format608Record[];
}): Format608Result {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  const lines = input.records.map(
    (rec) =>
      `${rec.ncf.trim().toUpperCase()}|${fmtDateYYYYMMDD(rec.voidDate)}|${rec.voidReasonCode}`,
  );
  const headerLine = `608|${companyRnc}|${input.periodYYYYMM}|${lines.length}`;
  return {
    format: '608',
    period: input.periodYYYYMM,
    recordCount: lines.length,
    headerLine,
    lines,
    txtContent: [headerLine, ...lines].join('\n'),
  };
}

export interface Format609Record {
  beneficiaryName: string;
  beneficiaryTaxId?: string;
  countryIso3: string;
  serviceType: string;
  paymentDate: Date | string;
  grossAmountDop: Decimal.Value;
  isrRetainedDop: Decimal.Value;
  e47Number?: string;
}

export interface Format609Result {
  format: '609';
  period: string;
  recordCount: number;
  headerLine: string;
  lines: string[];
  txtContent: string;
  totals: {
    grossAmountDop: string;
    isrRetainedDop: string;
  };
}

/**
 * Genera el Formato 609 (Pagos al Exterior, retención ISR Art. 305 / E47).
 */
export function generateFormat609(input: {
  companyTaxId: string;
  periodYYYYMM: string;
  records: Format609Record[];
}): Format609Result {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  let grossTotal = new ReportDecimal(0);
  let isrTotal = new ReportDecimal(0);

  const lines = input.records.map((rec) => {
    const gross = new ReportDecimal(rec.grossAmountDop);
    const isr = new ReportDecimal(rec.isrRetainedDop);
    grossTotal = grossTotal.plus(gross);
    isrTotal = isrTotal.plus(isr);

    return [
      rec.beneficiaryName.trim(),
      (rec.beneficiaryTaxId ?? '').trim(),
      rec.countryIso3.trim().toUpperCase(),
      rec.serviceType.trim(),
      fmtDateYYYYMMDD(rec.paymentDate),
      fmt2(gross),
      fmt2(isr),
      (rec.e47Number ?? '').trim().toUpperCase(),
    ].join('|');
  });

  const headerLine = `609|${companyRnc}|${input.periodYYYYMM}|${lines.length}`;
  return {
    format: '609',
    period: input.periodYYYYMM,
    recordCount: lines.length,
    headerLine,
    lines,
    txtContent: [headerLine, ...lines].join('\n'),
    totals: {
      grossAmountDop: fmt2(grossTotal),
      isrRetainedDop: fmt2(isrTotal),
    },
  };
}

export interface It1DraftInput {
  period: string;
  taxable18Dop: Decimal.Value;
  taxable16Dop: Decimal.Value;
  exemptOperationsDop: Decimal.Value;
  itbisCollectedDop: Decimal.Value;
  itbisPaidDeductibleDop: Decimal.Value;
  itbisRetainedFromThirdPartiesDop: Decimal.Value;
}

export interface It1DraftSummary {
  form: 'IT-1';
  period: string;
  totalOperationsDop: string;
  taxable18Dop: string;
  taxable16Dop: string;
  exemptOperationsDop: string;
  itbisCollectedDop: string;
  itbisPaidDeductibleDop: string;
  itbisRetainedFromThirdPartiesDop: string;
  netItbisPayableDop: string;
  creditCarryForwardDop: string;
}

export function buildIt1DraftSummary(input: It1DraftInput): It1DraftSummary {
  const t18 = new ReportDecimal(input.taxable18Dop);
  const t16 = new ReportDecimal(input.taxable16Dop);
  const exempt = new ReportDecimal(input.exemptOperationsDop);
  const totalOps = t18.plus(t16).plus(exempt);

  const collected = new ReportDecimal(input.itbisCollectedDop);
  const paid = new ReportDecimal(input.itbisPaidDeductibleDop);
  const retained = new ReportDecimal(input.itbisRetainedFromThirdPartiesDop);

  const net = collected.minus(paid).plus(retained);
  const payable = net.greaterThan(0) ? net : new ReportDecimal(0);
  const carryForward = net.lessThan(0) ? net.abs() : new ReportDecimal(0);

  return {
    form: 'IT-1',
    period: input.period,
    totalOperationsDop: fmt2(totalOps),
    taxable18Dop: fmt2(t18),
    taxable16Dop: fmt2(t16),
    exemptOperationsDop: fmt2(exempt),
    itbisCollectedDop: fmt2(collected),
    itbisPaidDeductibleDop: fmt2(paid),
    itbisRetainedFromThirdPartiesDop: fmt2(retained),
    netItbisPayableDop: fmt2(payable),
    creditCarryForwardDop: fmt2(carryForward),
  };
}

export interface Ir17DraftInput {
  period: string;
  isrRetainedServices2PercentDop: Decimal.Value;
  isrRetainedFees10PercentDop: Decimal.Value;
  isrRetainedForeign27PercentDop: Decimal.Value;
  otherIsrRetainedDop?: Decimal.Value;
}

export interface Ir17DraftSummary {
  form: 'IR-17';
  period: string;
  isrRetainedServices2PercentDop: string;
  isrRetainedFees10PercentDop: string;
  isrRetainedForeign27PercentDop: string;
  otherIsrRetainedDop: string;
  totalIr17PayableDop: string;
}

export function buildIr17DraftSummary(input: Ir17DraftInput): Ir17DraftSummary {
  const s2 = new ReportDecimal(input.isrRetainedServices2PercentDop);
  const f10 = new ReportDecimal(input.isrRetainedFees10PercentDop);
  const f27 = new ReportDecimal(input.isrRetainedForeign27PercentDop);
  const other = new ReportDecimal(input.otherIsrRetainedDop ?? 0);
  const total = s2.plus(f10).plus(f27).plus(other);

  return {
    form: 'IR-17',
    period: input.period,
    isrRetainedServices2PercentDop: fmt2(s2),
    isrRetainedFees10PercentDop: fmt2(f10),
    isrRetainedForeign27PercentDop: fmt2(f27),
    otherIsrRetainedDop: fmt2(other),
    totalIr17PayableDop: fmt2(total),
  };
}
