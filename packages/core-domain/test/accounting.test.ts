import { describe, expect, it } from 'vitest';
import {
  DO_STANDARD_CHART_OF_ACCOUNTS,
  buildPaymentJournalLines,
  buildPayrollJournalLines,
  buildPurchaseJournalLines,
  buildSaleJournalLines,
  computeGeneralLedger,
  computeIncomeStatement,
  computeTrialBalance,
  formatThermalTicket,
  validateBalancedJournalEntry,
} from '../src/index.js';

describe('@rubro/core-domain accounting-lite & POS ticket', () => {
  it('validates balanced double-entry journals and rejects unbalanced entries', () => {
    const ok = validateBalancedJournalEntry([
      { accountCode: '1101', debit: '1180.00', credit: '0' },
      { accountCode: '4101', debit: '0', credit: '1000.00' },
      { accountCode: '2102', debit: '0', credit: '180.00' },
    ]);
    expect(ok.isValid).toBe(true);

    const bad = validateBalancedJournalEntry([
      { accountCode: '1101', debit: '1000.00', credit: '0' },
      { accountCode: '4101', debit: '0', credit: '900.00' },
    ]);
    expect(bad.isValid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it('builds balanced automatic journals and computes ledger, trial balance, and income statement', () => {
    const accounts = [...DO_STANDARD_CHART_OF_ACCOUNTS];
    const saleLines = buildSaleJournalLines({ subtotal: '10000', taxTotal: '1800', isCash: false, cogsAmount: '4000' });
    const purchaseLines = buildPurchaseJournalLines({ subtotal: '5000', taxTotal: '900', itbisRetained: '900', isrRetained: '500' });
    const paymentLines = buildPaymentJournalLines({ direction: 'INCOMING', amount: '11800' });
    const payrollLines = buildPayrollJournalLines({ grossTotal: '2000', employeeTssTotal: '118.20', isrWithheldTotal: '0', employerTssTotal: '325.80' });

    for (const lines of [saleLines, purchaseLines, paymentLines, payrollLines]) {
      expect(validateBalancedJournalEntry(lines).isValid).toBe(true);
    }

    const entries = [
      { entryNumber: 'AS-000001', entryDate: '2026-06-01', sourceType: 'SALE' as const, description: 'Venta E31', lines: saleLines },
      { entryNumber: 'AS-000002', entryDate: '2026-06-02', sourceType: 'PURCHASE' as const, description: 'Compra E41', lines: purchaseLines },
      { entryNumber: 'AS-000003', entryDate: '2026-06-03', sourceType: 'PAYMENT' as const, description: 'Cobro ACH', lines: paymentLines },
      { entryNumber: 'AS-000004', entryDate: '2026-06-30', sourceType: 'PAYROLL' as const, description: 'Nómina', lines: payrollLines },
    ];

    const ledger = computeGeneralLedger(accounts, entries, '1103');
    expect(ledger).toHaveLength(2);
    expect(ledger[1]?.runningBalance).toBe('0.0000');

    const trial = computeTrialBalance(accounts, entries);
    expect(trial.isBalanced).toBe(true);

    const income = computeIncomeStatement(accounts, entries);
    expect(income.totalRevenue).toBe('10000.0000');
    expect(income.totalCogs).toBe('4000.0000');
    expect(income.grossProfit).toBe('6000.0000');
    expect(income.totalOperatingExpenses).toBe('2325.8000');
    expect(income.netIncome).toBe('3674.2000');
  });

  it('formats 58mm and 80mm thermal POS tickets', () => {
    const ticket58 = formatThermalTicket({
      companyName: 'Rubro Tienda',
      rnc: '130123456',
      receiptNumber: 'POS-000001',
      date: '2026-06-30',
      items: [{ name: 'Café Santo Domingo', quantity: 2, lineTotal: '700.00' }],
      subtotal: '700.00',
      taxTotal: '112.00',
      grandTotal: '812.00',
      tendered: '1000.00',
      change: '188.00',
      width: '58mm',
    });
    expect(ticket58).toContain('RUBRO TIENDA');
    expect(ticket58).toContain('DEVUELTA');
    expect(ticket58.split('\n').every((l) => l.length <= 32)).toBe(true);

    const ticket80 = formatThermalTicket({
      companyName: 'Rubro Tienda',
      rnc: '130123456',
      receiptNumber: 'POS-000001',
      date: '2026-06-30',
      items: [{ name: 'Café Santo Domingo', quantity: 2, lineTotal: '700.00' }],
      subtotal: '700.00',
      taxTotal: '112.00',
      grandTotal: '812.00',
      tendered: '1000.00',
      change: '188.00',
      width: '80mm',
    });
    expect(ticket80.split('\n').every((l) => l.length <= 48)).toBe(true);
  });
});
