import { describe, expect, it } from 'vitest';
import {
  autoPostSaleSchema,
  closeCashRegisterSchema,
  createAccountSchema,
  createJournalEntrySchema,
  openCashRegisterSchema,
  posCheckoutSchema,
} from '../src/index.js';

describe('@rubro/shared Phase 5 accounting & POS schemas', () => {
  it('validates account, journal entry, and auto-post schemas', () => {
    expect(
      createAccountSchema.parse({
        companyId: 'cmp-1',
        code: '1101',
        name: 'Caja General',
        category: 'ASSET',
        normalBalance: 'DEBIT',
      }).code,
    ).toBe('1101');

    expect(
      createJournalEntrySchema.parse({
        companyId: 'cmp-1',
        entryDate: '2026-06-30',
        description: 'Apertura de capital',
        lines: [
          { accountCode: '1102', debit: '50000.00', credit: '0' },
          { accountCode: '3101', debit: '0', credit: '50000.00' },
        ],
      }).sourceType,
    ).toBe('MANUAL');

    expect(
      autoPostSaleSchema.parse({
        companyId: 'cmp-1',
        entryDate: '2026-06-30',
        subtotal: '1000.00',
        taxTotal: '180.00',
      }).isCash,
    ).toBe(false);
  });

  it('validates POS open, checkout, and close schemas', () => {
    expect(
      openCashRegisterSchema.parse({
        companyId: 'cmp-1',
        registerCode: 'CAJA-01',
        cashierName: 'María López',
        openingCashDop: '5000.00',
      }).registerCode,
    ).toBe('CAJA-01');

    expect(
      posCheckoutSchema.parse({
        companyId: 'cmp-1',
        sessionId: 'ses-1',
        amountTendered: '1000.00',
        items: [{ name: 'Café', unitPrice: '350.00' }],
      }).paymentMethod,
    ).toBe('CASH');

    expect(closeCashRegisterSchema.parse({ countedCashDop: '5812.00' }).countedCashDop).toBe(
      '5812.00',
    );
  });
});
