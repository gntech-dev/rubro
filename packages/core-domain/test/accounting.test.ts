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

  it('matches Dominican Republic retail reference receipt layout with NCF, seller, SKU and totals', () => {
    const ticket = formatThermalTicket({
      companyName: 'Ferreteria Elizabeth E.I.R.L.',
      companyAddress: 'Tiburcio Millan Lopez 191 Esq.Tte. Amado',
      companyPhone: '809-556-4990',
      rnc: '130682692',
      fiscalNumber: 'B0200404342',
      receiptNumber: '00404345',
      date: '2026-12-22T11:24:26',
      cashierName: 'TIENDA',
      registerCode: 'CAJA',
      customerName: 'CONTADO',
      items: [
        {
          sku: '080413',
          name: 'Tarugo plomo corto 5/16 x 1/2 x 13/4',
          quantity: 2,
          unitPrice: 25,
          lineTotal: '50.00',
        },
      ],
      subtotal: '42.37',
      taxTotal: '7.63',
      grandTotal: '50.00',
      tendered: '100.00',
      change: '50.00',
      width: '80mm',
    });
    expect(ticket).toContain('FERRETERIA ELIZABETH E.I.R.L.');
    expect(ticket).toContain('RNC-130682692');
    expect(ticket).toContain('CONSUMIDOR FINAL');
    expect(ticket).toContain('FACTURA CONTADO');
    expect(ticket).toContain('NCF: B0200404342');
    expect(ticket).toContain('No.: 00404345');
    expect(ticket).toContain('22-12-2026');
    expect(ticket).toContain('VENDED.: TIENDA');
    expect(ticket).toContain('CODIGO');
    expect(ticket).toContain('080413');
    expect(ticket).toContain('TARUGO PLOMO CORTO 5/16 X 1/2 X 13/4');
    expect(ticket).toContain('SUB-TOTAL :');
    expect(ticket).toContain('DESCUENTO :');
    expect(ticket).toContain('ITBIS :');
    expect(ticket).toContain('A PAGAR :');
    expect(ticket).toContain('EFECTIVO :');
    expect(ticket).toContain('DEVUELTA :');
    expect(ticket).toContain('Gracias por Preferirnos');
    expect(ticket.split('\n').every((l) => l.length <= 48)).toBe(true);
  });
});
