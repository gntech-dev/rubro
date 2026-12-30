import Decimal from 'decimal.js';

const AcctDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type AccountCategory = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
export type NormalBalance = 'DEBIT' | 'CREDIT';
export type JournalSourceType =
  | 'MANUAL'
  | 'SALE'
  | 'PURCHASE'
  | 'PAYMENT'
  | 'INVENTORY'
  | 'PAYROLL'
  | 'POS';

export interface ChartAccount {
  code: string;
  name: string;
  category: AccountCategory;
  normalBalance: NormalBalance;
  isSystem?: boolean;
}

export interface JournalLineInput {
  accountCode: string;
  description?: string;
  debit: Decimal.Value;
  credit: Decimal.Value;
}

export interface JournalEntryInput {
  entryNumber: string;
  entryDate: string;
  sourceType: JournalSourceType;
  description: string;
  lines: JournalLineInput[];
}

export const DO_STANDARD_CHART_OF_ACCOUNTS: readonly ChartAccount[] = [
  { code: '1101', name: 'Caja General y Caja Chica', category: 'ASSET', normalBalance: 'DEBIT', isSystem: true },
  { code: '1102', name: 'Bancos', category: 'ASSET', normalBalance: 'DEBIT', isSystem: true },
  { code: '1103', name: 'Cuentas por Cobrar Clientes', category: 'ASSET', normalBalance: 'DEBIT', isSystem: true },
  { code: '1104', name: 'Inventario de Mercancías', category: 'ASSET', normalBalance: 'DEBIT', isSystem: true },
  { code: '1105', name: 'ITBIS Adelantado (Crédito Fiscal)', category: 'ASSET', normalBalance: 'DEBIT', isSystem: true },
  { code: '2101', name: 'Cuentas por Pagar Proveedores', category: 'LIABILITY', normalBalance: 'CREDIT', isSystem: true },
  { code: '2102', name: 'ITBIS por Pagar', category: 'LIABILITY', normalBalance: 'CREDIT', isSystem: true },
  { code: '2103', name: 'Retenciones Fiscales por Pagar (ITBIS/ISR)', category: 'LIABILITY', normalBalance: 'CREDIT', isSystem: true },
  { code: '2104', name: 'TSS e INFOTEP por Pagar', category: 'LIABILITY', normalBalance: 'CREDIT', isSystem: true },
  { code: '2105', name: 'Sueldos y Nómina por Pagar', category: 'LIABILITY', normalBalance: 'CREDIT', isSystem: true },
  { code: '3101', name: 'Capital Social', category: 'EQUITY', normalBalance: 'CREDIT', isSystem: true },
  { code: '4101', name: 'Ingresos por Ventas', category: 'REVENUE', normalBalance: 'CREDIT', isSystem: true },
  { code: '5101', name: 'Costo de Ventas', category: 'EXPENSE', normalBalance: 'DEBIT', isSystem: true },
  { code: '6101', name: 'Gastos de Sueldos y Salarios', category: 'EXPENSE', normalBalance: 'DEBIT', isSystem: true },
  { code: '6102', name: 'Aportes Patronales TSS e INFOTEP', category: 'EXPENSE', normalBalance: 'DEBIT', isSystem: true },
  { code: '6103', name: 'Gastos Operativos Generales', category: 'EXPENSE', normalBalance: 'DEBIT', isSystem: true },
  { code: '6104', name: 'Diferencial Cambiario', category: 'EXPENSE', normalBalance: 'DEBIT', isSystem: true },
] as const;

export interface BalancedJournalValidationResult {
  isValid: boolean;
  totalDebits: string;
  totalCredits: string;
  difference: string;
  errors: string[];
}

function fmt4(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

export function validateBalancedJournalEntry(
  lines: JournalLineInput[],
): BalancedJournalValidationResult {
  const errors: string[] = [];
  if (lines.length < 2) {
    errors.push('Un asiento contable debe tener al menos 2 líneas.');
  }

  let totalDebits = new AcctDecimal(0);
  let totalCredits = new AcctDecimal(0);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const debit = new AcctDecimal(line.debit ?? 0);
    const credit = new AcctDecimal(line.credit ?? 0);

    if (debit.isNegative() || credit.isNegative()) {
      errors.push(`Línea ${i + 1}: débito y crédito no pueden ser negativos.`);
    }
    if (debit.greaterThan(0) && credit.greaterThan(0)) {
      errors.push(`Línea ${i + 1}: no puede tener débito y crédito positivos simultáneamente.`);
    }
    totalDebits = totalDebits.plus(debit);
    totalCredits = totalCredits.plus(credit);
  }

  if (totalDebits.lessThanOrEqualTo(0)) {
    errors.push('El asiento contable debe registrar un monto mayor que cero.');
  }

  const diff = totalDebits.minus(totalCredits).abs();
  if (diff.greaterThan('0.0001')) {
    errors.push(
      `Partida doble desbalanceada: débitos (${totalDebits.toFixed(2)}) ≠ créditos (${totalCredits.toFixed(2)}).`,
    );
  }

  return {
    isValid: errors.length === 0,
    totalDebits: fmt4(totalDebits),
    totalCredits: fmt4(totalCredits),
    difference: fmt4(diff),
    errors,
  };
}

export function buildSaleJournalLines(params: {
  subtotal: Decimal.Value;
  taxTotal: Decimal.Value;
  isCash: boolean;
  cogsAmount?: Decimal.Value;
}): JournalLineInput[] {
  const subtotal = new AcctDecimal(params.subtotal);
  const tax = new AcctDecimal(params.taxTotal);
  const grandTotal = subtotal.plus(tax);
  const debitAccount = params.isCash ? '1101' : '1103';

  const lines: JournalLineInput[] = [
    { accountCode: debitAccount, description: params.isCash ? 'Venta al contado' : 'Venta a crédito', debit: fmt4(grandTotal), credit: '0.0000' },
    { accountCode: '4101', description: 'Ingresos por ventas', debit: '0.0000', credit: fmt4(subtotal) },
  ];
  if (tax.greaterThan(0)) {
    lines.push({ accountCode: '2102', description: 'ITBIS facturado', debit: '0.0000', credit: fmt4(tax) });
  }
  const cogs = new AcctDecimal(params.cogsAmount ?? 0);
  if (cogs.greaterThan(0)) {
    lines.push(
      { accountCode: '5101', description: 'Costo de ventas', debit: fmt4(cogs), credit: '0.0000' },
      { accountCode: '1104', description: 'Salida de inventario', debit: '0.0000', credit: fmt4(cogs) },
    );
  }
  return lines;
}

export function buildPurchaseJournalLines(params: {
  subtotal: Decimal.Value;
  taxTotal: Decimal.Value;
  itbisRetained?: Decimal.Value;
  isrRetained?: Decimal.Value;
  toInventory?: boolean;
}): JournalLineInput[] {
  const subtotal = new AcctDecimal(params.subtotal);
  const tax = new AcctDecimal(params.taxTotal);
  const itbisRet = new AcctDecimal(params.itbisRetained ?? 0);
  const isrRet = new AcctDecimal(params.isrRetained ?? 0);
  const retentions = itbisRet.plus(isrRet);
  const netPayable = subtotal.plus(tax).minus(retentions);

  const lines: JournalLineInput[] = [
    {
      accountCode: params.toInventory === false ? '6103' : '1104',
      description: params.toInventory === false ? 'Gasto operativo' : 'Entrada de inventario',
      debit: fmt4(subtotal),
      credit: '0.0000',
    },
  ];
  if (tax.greaterThan(0)) {
    lines.push({ accountCode: '1105', description: 'ITBIS adelantado en compras', debit: fmt4(tax), credit: '0.0000' });
  }
  if (retentions.greaterThan(0)) {
    lines.push({ accountCode: '2103', description: 'Retenciones ITBIS/ISR', debit: '0.0000', credit: fmt4(retentions) });
  }
  lines.push({ accountCode: '2101', description: 'Cuentas por pagar proveedor', debit: '0.0000', credit: fmt4(netPayable) });
  return lines;
}

export function buildPaymentJournalLines(params: {
  direction: 'INCOMING' | 'OUTGOING';
  amount: Decimal.Value;
  isCash?: boolean;
}): JournalLineInput[] {
  const amount = new AcctDecimal(params.amount);
  const treasuryCode = params.isCash ? '1101' : '1102';
  if (params.direction === 'INCOMING') {
    return [
      { accountCode: treasuryCode, description: 'Cobro recibido', debit: fmt4(amount), credit: '0.0000' },
      { accountCode: '1103', description: 'Aplicación CxC', debit: '0.0000', credit: fmt4(amount) },
    ];
  }
  return [
    { accountCode: '2101', description: 'Pago CxP proveedor', debit: fmt4(amount), credit: '0.0000' },
    { accountCode: treasuryCode, description: 'Salida tesorería', debit: '0.0000', credit: fmt4(amount) },
  ];
}

export function buildPayrollJournalLines(params: {
  grossTotal: Decimal.Value;
  employeeTssTotal: Decimal.Value;
  isrWithheldTotal: Decimal.Value;
  employerTssTotal: Decimal.Value;
}): JournalLineInput[] {
  const gross = new AcctDecimal(params.grossTotal);
  const empTss = new AcctDecimal(params.employeeTssTotal);
  const isr = new AcctDecimal(params.isrWithheldTotal);
  const patTss = new AcctDecimal(params.employerTssTotal);
  const netPay = gross.minus(empTss).minus(isr);
  const totalTss = empTss.plus(patTss);

  const lines: JournalLineInput[] = [
    { accountCode: '6101', description: 'Gasto sueldos y salarios', debit: fmt4(gross), credit: '0.0000' },
  ];
  if (patTss.greaterThan(0)) {
    lines.push({ accountCode: '6102', description: 'Aportes patronales TSS/INFOTEP', debit: fmt4(patTss), credit: '0.0000' });
  }
  if (totalTss.greaterThan(0)) {
    lines.push({ accountCode: '2104', description: 'TSS e INFOTEP por pagar', debit: '0.0000', credit: fmt4(totalTss) });
  }
  if (isr.greaterThan(0)) {
    lines.push({ accountCode: '2103', description: 'ISR salarial por pagar', debit: '0.0000', credit: fmt4(isr) });
  }
  lines.push({ accountCode: '2105', description: 'Nómina neta por pagar', debit: '0.0000', credit: fmt4(netPay) });
  return lines;
}

export interface GeneralLedgerRow {
  entryNumber: string;
  entryDate: string;
  accountCode: string;
  accountName: string;
  description: string;
  debit: string;
  credit: string;
  runningBalance: string;
}

export function computeGeneralLedger(
  accounts: ChartAccount[],
  entries: JournalEntryInput[],
  accountCodeFilter?: string,
): GeneralLedgerRow[] {
  const acctMap = new Map(accounts.map((a) => [a.code, a]));
  const balances = new Map<string, Decimal>();
  const rows: GeneralLedgerRow[] = [];

  for (const entry of entries) {
    for (const line of entry.lines) {
      if (accountCodeFilter && line.accountCode !== accountCodeFilter) continue;
      const acct = acctMap.get(line.accountCode);
      if (!acct) continue;

      const debit = new AcctDecimal(line.debit ?? 0);
      const credit = new AcctDecimal(line.credit ?? 0);
      const prev = balances.get(acct.code) ?? new AcctDecimal(0);
      const delta = acct.normalBalance === 'DEBIT' ? debit.minus(credit) : credit.minus(debit);
      const next = prev.plus(delta);
      balances.set(acct.code, next);

      rows.push({
        entryNumber: entry.entryNumber,
        entryDate: entry.entryDate,
        accountCode: acct.code,
        accountName: acct.name,
        description: line.description ?? entry.description,
        debit: fmt4(debit),
        credit: fmt4(credit),
        runningBalance: fmt4(next),
      });
    }
  }

  return rows;
}

export interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  category: AccountCategory;
  debitTotal: string;
  creditTotal: string;
  balance: string;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebits: string;
  totalCredits: string;
  isBalanced: boolean;
}

export function computeTrialBalance(
  accounts: ChartAccount[],
  entries: JournalEntryInput[],
): TrialBalanceReport {
  const debitSums = new Map<string, Decimal>();
  const creditSums = new Map<string, Decimal>();

  for (const entry of entries) {
    for (const line of entry.lines) {
      debitSums.set(
        line.accountCode,
        (debitSums.get(line.accountCode) ?? new AcctDecimal(0)).plus(line.debit ?? 0),
      );
      creditSums.set(
        line.accountCode,
        (creditSums.get(line.accountCode) ?? new AcctDecimal(0)).plus(line.credit ?? 0),
      );
    }
  }

  let totalDebits = new AcctDecimal(0);
  let totalCredits = new AcctDecimal(0);
  const rows: TrialBalanceRow[] = [];

  for (const acct of accounts) {
    const d = debitSums.get(acct.code) ?? new AcctDecimal(0);
    const c = creditSums.get(acct.code) ?? new AcctDecimal(0);
    if (d.isZero() && c.isZero()) continue;

    totalDebits = totalDebits.plus(d);
    totalCredits = totalCredits.plus(c);
    const bal = acct.normalBalance === 'DEBIT' ? d.minus(c) : c.minus(d);

    rows.push({
      accountCode: acct.code,
      accountName: acct.name,
      category: acct.category,
      debitTotal: fmt4(d),
      creditTotal: fmt4(c),
      balance: fmt4(bal),
    });
  }

  return {
    rows,
    totalDebits: fmt4(totalDebits),
    totalCredits: fmt4(totalCredits),
    isBalanced: totalDebits.minus(totalCredits).abs().lessThanOrEqualTo('0.0001'),
  };
}

export interface IncomeStatementReport {
  totalRevenue: string;
  totalCogs: string;
  grossProfit: string;
  totalOperatingExpenses: string;
  netIncome: string;
}

export function computeIncomeStatement(
  accounts: ChartAccount[],
  entries: JournalEntryInput[],
): IncomeStatementReport {
  const trial = computeTrialBalance(accounts, entries);
  let revenue = new AcctDecimal(0);
  let cogs = new AcctDecimal(0);
  let opex = new AcctDecimal(0);

  for (const row of trial.rows) {
    const bal = new AcctDecimal(row.balance);
    if (row.category === 'REVENUE') {
      revenue = revenue.plus(bal);
    } else if (row.category === 'EXPENSE') {
      if (row.accountCode.startsWith('5')) {
        cogs = cogs.plus(bal);
      } else {
        opex = opex.plus(bal);
      }
    }
  }

  const grossProfit = revenue.minus(cogs);
  const netIncome = grossProfit.minus(opex);

  return {
    totalRevenue: fmt4(revenue),
    totalCogs: fmt4(cogs),
    grossProfit: fmt4(grossProfit),
    totalOperatingExpenses: fmt4(opex),
    netIncome: fmt4(netIncome),
  };
}

export interface ThermalTicketItem {
  name: string;
  quantity: string | number;
  lineTotal: string;
}

export interface ThermalTicketInput {
  companyName: string;
  rnc: string;
  receiptNumber: string;
  date: string;
  customerName?: string;
  customerTaxId?: string;
  discountTotal?: string;
  discountReason?: string;
  discountAuthorizedByName?: string;
  items: ThermalTicketItem[];
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
  tendered: string;
  change: string;
  paymentMethod?: 'CASH' | 'CARD' | 'TRANSFER' | 'MIXED';
  payments?: Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }>;
  width?: '58mm' | '80mm';
}

export function formatThermalTicket(input: ThermalTicketInput): string {
  const cols = input.width === '58mm' ? 32 : 48;
  const sep = '-'.repeat(cols);
  const center = (txt: string) => {
    const trimmed = txt.slice(0, cols);
    const pad = Math.max(0, Math.floor((cols - trimmed.length) / 2));
    return `${' '.repeat(pad)}${trimmed}`;
  };
  const lr = (left: string, right: string) => {
    const space = Math.max(1, cols - left.length - right.length);
    return `${left}${' '.repeat(space)}${right}`.slice(0, cols);
  };

  const customerLabel = (input.customerName?.trim() || 'CONSUMIDOR FINAL').slice(0, cols - 9);
  const lines = [
    center(input.companyName.toUpperCase()),
    center(`RNC: ${input.rnc}`),
    sep,
    lr(`TICKET: ${input.receiptNumber}`, input.date.slice(0, 10)),
    `CLIENTE: ${customerLabel}`,
    ...(input.customerTaxId?.trim() ? [`RNC/CED: ${input.customerTaxId.trim()}`.slice(0, cols)] : []),
    sep,
  ];

  for (const item of input.items) {
    const qtyLabel = `${item.quantity}x ${item.name}`.slice(0, cols - 11);
    const priceLabel = `RD$${Number(item.lineTotal).toFixed(2)}`;
    lines.push(lr(qtyLabel, priceLabel));
  }

  const discountAmount = Number(input.discountTotal ?? 0);
  const methodLabels: Record<'CASH' | 'CARD' | 'TRANSFER', string> = {
    CASH: 'EFECTIVO',
    CARD: 'TARJETA',
    TRANSFER: 'TRANSFERENCIA',
  };
  lines.push(sep);
  if (discountAmount > 0) {
    lines.push(lr('DESCUENTO', `-RD$${discountAmount.toFixed(2)}`));
    if (input.discountReason?.trim()) {
      lines.push(`MOTIVO: ${input.discountReason.trim()}`.slice(0, cols));
    }
    if (input.discountAuthorizedByName?.trim()) {
      lines.push(`AUT: ${input.discountAuthorizedByName.trim()}`.slice(0, cols));
    }
  }
  lines.push(
    lr('SUBTOTAL', `RD$${Number(input.subtotal).toFixed(2)}`),
    lr('ITBIS', `RD$${Number(input.taxTotal).toFixed(2)}`),
    lr('TOTAL', `RD$${Number(input.grandTotal).toFixed(2)}`),
  );
  if (input.payments && input.payments.length > 0) {
    for (const split of input.payments) {
      lines.push(lr(methodLabels[split.method], `RD$${Number(split.amount).toFixed(2)}`));
    }
  } else {
    const label = input.paymentMethod && input.paymentMethod !== 'MIXED'
      ? methodLabels[input.paymentMethod]
      : 'EFECTIVO';
    lines.push(lr(label, `RD$${Number(input.tendered).toFixed(2)}`));
  }
  lines.push(
    lr('DEVUELTA', `RD$${Number(input.change).toFixed(2)}`),
    sep,
    center('Gracias por su compra'),
  );

  return lines.join('\n');
}
