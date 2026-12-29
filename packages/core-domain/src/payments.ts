import Decimal from 'decimal.js';
import type { CurrencyCode } from './money.js';

const TreasuryDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type PaymentDirection = 'INCOMING' | 'OUTGOING';

export type PaymentMethod =
  | 'CASH'
  | 'BANK_TRANSFER_ACH'
  | 'BANK_TRANSFER_LBTR'
  | 'CHECK'
  | 'CARD'
  | 'AZUL'
  | 'CARDNET'
  | 'CREDIT_NOTE'
  | 'ADVANCE';

export type AgingBucketKey =
  | 'CURRENT'
  | 'DAYS_1_30'
  | 'DAYS_31_60'
  | 'DAYS_61_90'
  | 'OVER_90';

export interface AgingItemInput {
  documentId: string;
  documentNumber: string;
  counterpartyId: string;
  issueDate: Date;
  dueDate: Date;
  openBalanceDop: Decimal.Value;
}

export interface AgingItemResult {
  documentId: string;
  documentNumber: string;
  counterpartyId: string;
  issueDate: string;
  dueDate: string;
  daysOverdue: number;
  bucket: AgingBucketKey;
  openBalanceDop: string;
}

export interface AgingReportResult {
  asOfDate: string;
  buckets: Record<AgingBucketKey, string>;
  totalOpenDop: string;
  items: AgingItemResult[];
}

export interface ExchangeDifferenceInput {
  direction: PaymentDirection;
  currency: CurrencyCode;
  foreignAmount: Decimal.Value;
  invoiceExchangeRate: Decimal.Value;
  paymentExchangeRate: Decimal.Value;
}

export interface ExchangeDifferenceResult {
  baseInvoiceAmount: string;
  basePaymentAmount: string;
  fxDifferenceDop: string;
  classification: 'FX_GAIN' | 'FX_LOSS' | 'NONE';
}

export interface BankStatementLineInput {
  externalId: string;
  transactionDate: string;
  reference: string;
  description: string;
  amount: string;
}

export interface BankLedgerEntryInput {
  paymentId: string;
  paymentDate: string;
  reference: string;
  signedAmount: string;
}

export interface BankReconciliationMatch {
  externalId: string;
  paymentId: string;
  transactionDate: string;
  paymentDate: string;
  amount: string;
  referenceMatched: boolean;
}

export interface BankReconciliationResult {
  matched: BankReconciliationMatch[];
  unmatchedStatementLines: BankStatementLineInput[];
  unmatchedLedgerEntries: BankLedgerEntryInput[];
  matchedTotal: string;
  unmatchedStatementTotal: string;
}

const MS_PER_DAY = 86_400_000;

function toUtcDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / MS_PER_DAY);
}

function classifyAgingBucket(daysOverdue: number): AgingBucketKey {
  if (daysOverdue <= 0) return 'CURRENT';
  if (daysOverdue <= 30) return 'DAYS_1_30';
  if (daysOverdue <= 60) return 'DAYS_31_60';
  if (daysOverdue <= 90) return 'DAYS_61_90';
  return 'OVER_90';
}

/**
 * Calcula el reporte de antigüedad de saldos (aging) para CxC o CxP.
 * Ignora documentos con saldo abierto <= 0.
 */
export function computeAgingReport(
  items: AgingItemInput[],
  asOfDate: Date = new Date(),
): AgingReportResult {
  const asOfDay = toUtcDayNumber(asOfDate);
  const totals: Record<AgingBucketKey, Decimal> = {
    CURRENT: new TreasuryDecimal(0),
    DAYS_1_30: new TreasuryDecimal(0),
    DAYS_31_60: new TreasuryDecimal(0),
    DAYS_61_90: new TreasuryDecimal(0),
    OVER_90: new TreasuryDecimal(0),
  };

  let totalOpen = new TreasuryDecimal(0);
  const results: AgingItemResult[] = [];

  for (const item of items) {
    const balance = new TreasuryDecimal(item.openBalanceDop);
    if (balance.lessThanOrEqualTo(0)) {
      continue;
    }

    const daysOverdue = Math.max(0, asOfDay - toUtcDayNumber(item.dueDate));
    const bucket = classifyAgingBucket(daysOverdue);
    totals[bucket] = totals[bucket].plus(balance);
    totalOpen = totalOpen.plus(balance);

    results.push({
      documentId: item.documentId,
      documentNumber: item.documentNumber,
      counterpartyId: item.counterpartyId,
      issueDate: item.issueDate.toISOString().slice(0, 10),
      dueDate: item.dueDate.toISOString().slice(0, 10),
      daysOverdue,
      bucket,
      openBalanceDop: balance.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    });
  }

  return {
    asOfDate: asOfDate.toISOString().slice(0, 10),
    buckets: {
      CURRENT: totals.CURRENT.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      DAYS_1_30: totals.DAYS_1_30.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      DAYS_31_60: totals.DAYS_31_60.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      DAYS_61_90: totals.DAYS_61_90.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      OVER_90: totals.OVER_90.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    },
    totalOpenDop: totalOpen.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    items: results,
  };
}

/**
 * Calcula el diferencial cambiario exacto en DOP entre el registro del documento
 * y la liquidación del pago.
 * - INCOMING (CxC): (paymentRate - invoiceRate) * foreignAmount
 * - OUTGOING (CxP): (invoiceRate - paymentRate) * foreignAmount
 */
export function computeExchangeDifference(
  input: ExchangeDifferenceInput,
): ExchangeDifferenceResult {
  const amount = new TreasuryDecimal(input.foreignAmount);
  if (amount.isNegative()) {
    throw new Error('El monto del pago no puede ser negativo.');
  }

  const invoiceRate =
    input.currency === 'DOP' ? new TreasuryDecimal(1) : new TreasuryDecimal(input.invoiceExchangeRate);
  const paymentRate =
    input.currency === 'DOP' ? new TreasuryDecimal(1) : new TreasuryDecimal(input.paymentExchangeRate);

  if (invoiceRate.lessThanOrEqualTo(0) || paymentRate.lessThanOrEqualTo(0)) {
    throw new Error('La tasa de cambio debe ser mayor que cero.');
  }

  const baseInvoiceAmount = amount.times(invoiceRate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const basePaymentAmount = amount.times(paymentRate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

  const rawDiff =
    input.direction === 'INCOMING'
      ? basePaymentAmount.minus(baseInvoiceAmount)
      : baseInvoiceAmount.minus(basePaymentAmount);

  const fxDifference = rawDiff.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const classification: ExchangeDifferenceResult['classification'] = fxDifference.greaterThan(0)
    ? 'FX_GAIN'
    : fxDifference.lessThan(0)
      ? 'FX_LOSS'
      : 'NONE';

  return {
    baseInvoiceAmount: baseInvoiceAmount.toFixed(4),
    basePaymentAmount: basePaymentAmount.toFixed(4),
    fxDifferenceDop: fxDifference.toFixed(4),
    classification,
  };
}

/**
 * Parsea un extracto bancario CSV con cabecera date,reference,description,amount
 * (o fecha,referencia,descripcion,monto).
 */
export function parseBankStatementCsv(csvText: string): BankStatementLineInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return [];
  }

  const firstRow = splitCsvRow(lines[0] ?? '').map((h) => h.trim().toLowerCase());
  const dateIdx = firstRow.findIndex((h) => h === 'date' || h === 'fecha');
  const refIdx = firstRow.findIndex((h) => h === 'reference' || h === 'referencia');
  const descIdx = firstRow.findIndex((h) => h === 'description' || h === 'descripcion' || h === 'descripción');
  const amtIdx = firstRow.findIndex((h) => h === 'amount' || h === 'monto');

  if (dateIdx === -1 || amtIdx === -1) {
    throw new Error('El CSV debe incluir al menos las columnas date/fecha y amount/monto.');
  }

  const results: BankStatementLineInput[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvRow(lines[i] ?? '');
    const transactionDate = (cols[dateIdx] ?? '').trim();
    const reference = refIdx >= 0 ? (cols[refIdx] ?? '').trim() : '';
    const description = descIdx >= 0 ? (cols[descIdx] ?? '').trim() : '';
    const rawAmount = (cols[amtIdx] ?? '').trim().replace(/,/g, '');

    if (!transactionDate || !rawAmount) {
      continue;
    }

    const amountDec = new TreasuryDecimal(rawAmount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    results.push({
      externalId: `CSV-${i}-${reference || transactionDate}`,
      transactionDate,
      reference,
      description,
      amount: amountDec.toFixed(4),
    });
  }

  return results;
}

function splitCsvRow(row: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function extractOfxTag(block: string, tag: string): string {
  const closedRegex = new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i');
  const closedMatch = closedRegex.exec(block);
  if (closedMatch?.[1] !== undefined) {
    return closedMatch[1].trim();
  }
  const sgmlRegex = new RegExp(`<${tag}>([^\\r\\n<]+)`, 'i');
  const sgmlMatch = sgmlRegex.exec(block);
  return sgmlMatch?.[1]?.trim() ?? '';
}

function formatOfxDate(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return raw.trim();
}

/**
 * Parsea transacciones OFX (<STMTTRN>...</STMTTRN>) compatibles con SGML o XML.
 */
export function parseBankStatementOfx(ofxText: string): BankStatementLineInput[] {
  const matches = ofxText.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  const results: BankStatementLineInput[] = [];

  for (let i = 0; i < matches.length; i += 1) {
    const block = matches[i] ?? '';
    const fitId = extractOfxTag(block, 'FITID') || `OFX-${i + 1}`;
    const dtPosted = extractOfxTag(block, 'DTPOSTED');
    const trnAmt = extractOfxTag(block, 'TRNAMT');
    const name = extractOfxTag(block, 'NAME');
    const memo = extractOfxTag(block, 'MEMO');
    const checkNum = extractOfxTag(block, 'CHECKNUM');
    const refNum = extractOfxTag(block, 'REFNUM');

    if (!dtPosted || !trnAmt) {
      continue;
    }

    const amountDec = new TreasuryDecimal(trnAmt.replace(/,/g, '')).toDecimalPlaces(
      4,
      Decimal.ROUND_HALF_UP,
    );

    results.push({
      externalId: fitId,
      transactionDate: formatOfxDate(dtPosted),
      reference: refNum || checkNum || fitId,
      description: [name, memo].filter(Boolean).join(' - '),
      amount: amountDec.toFixed(4),
    });
  }

  return results;
}

function dayDiff(dateA: string, dateB: string): number {
  const parsedA = new Date(`${dateA.slice(0, 10)}T00:00:00Z`);
  const parsedB = new Date(`${dateB.slice(0, 10)}T00:00:00Z`);
  return Math.abs(toUtcDayNumber(parsedA) - toUtcDayNumber(parsedB));
}

function normalizeRef(ref: string): string {
  return ref.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Concilia líneas de extracto bancario contra movimientos de tesorería 1-a-1.
 * Empareja por monto exacto (tolerancia 0.0001), fecha dentro de toleranceDays
 * y prioriza coincidencias de referencia.
 */
export function matchBankStatementLines(
  statementLines: BankStatementLineInput[],
  ledgerEntries: BankLedgerEntryInput[],
  toleranceDays = 3,
): BankReconciliationResult {
  const usedLedgerIds = new Set<string>();
  const matched: BankReconciliationMatch[] = [];
  const unmatchedStatementLines: BankStatementLineInput[] = [];
  let matchedTotal = new TreasuryDecimal(0);
  let unmatchedStatementTotal = new TreasuryDecimal(0);

  for (const line of statementLines) {
    const lineAmount = new TreasuryDecimal(line.amount);
    const lineRef = normalizeRef(line.reference);

    const candidates = ledgerEntries.filter((entry) => {
      if (usedLedgerIds.has(entry.paymentId)) return false;
      const entryAmount = new TreasuryDecimal(entry.signedAmount);
      if (entryAmount.minus(lineAmount).abs().greaterThan('0.0001')) return false;
      return dayDiff(line.transactionDate, entry.paymentDate) <= toleranceDays;
    });

    const exactRefCandidate =
      lineRef.length > 0
        ? candidates.find((c) => {
            const cRef = normalizeRef(c.reference);
            return cRef.length > 0 && (cRef === lineRef || cRef.includes(lineRef) || lineRef.includes(cRef));
          })
        : undefined;

    const chosen = exactRefCandidate ?? candidates[0];
    if (chosen) {
      usedLedgerIds.add(chosen.paymentId);
      matchedTotal = matchedTotal.plus(lineAmount);
      matched.push({
        externalId: line.externalId,
        paymentId: chosen.paymentId,
        transactionDate: line.transactionDate,
        paymentDate: chosen.paymentDate,
        amount: lineAmount.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        referenceMatched: Boolean(exactRefCandidate),
      });
    } else {
      unmatchedStatementTotal = unmatchedStatementTotal.plus(lineAmount);
      unmatchedStatementLines.push(line);
    }
  }

  const unmatchedLedgerEntries = ledgerEntries.filter((entry) => !usedLedgerIds.has(entry.paymentId));

  return {
    matched,
    unmatchedStatementLines,
    unmatchedLedgerEntries,
    matchedTotal: matchedTotal.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    unmatchedStatementTotal: unmatchedStatementTotal
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4),
  };
}
