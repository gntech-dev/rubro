import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  bankStatementLines,
  bankStatements,
  fiscalVoidRecords,
  foreignPaymentRecords,
  paymentAllocations,
  paymentGatewayIntents,
  payments,
  specialFiscalDocuments,
  treasuryAccounts,
} from '../src/index.js';

describe('@rubro/database Phase 3 schemas', () => {
  it('defines treasury, payments, reconciliation, gateways, and DGII report tables', () => {
    expect(getTableConfig(treasuryAccounts).name).toBe('treasury_accounts');
    expect(getTableConfig(payments).name).toBe('payments');
    expect(getTableConfig(paymentAllocations).name).toBe('payment_allocations');
    expect(getTableConfig(bankStatements).name).toBe('bank_statements');
    expect(getTableConfig(bankStatementLines).name).toBe('bank_statement_lines');
    expect(getTableConfig(paymentGatewayIntents).name).toBe('payment_gateway_intents');
    expect(getTableConfig(specialFiscalDocuments).name).toBe('special_fiscal_documents');
    expect(getTableConfig(fiscalVoidRecords).name).toBe('fiscal_void_records');
    expect(getTableConfig(foreignPaymentRecords).name).toBe('foreign_payment_records');
  });

  it('uses NUMERIC(18,4) on monetary and exchange rate columns', () => {
    const balance = getTableConfig(treasuryAccounts).columns.find(
      (c) => c.name === 'current_balance',
    );
    expect(balance?.getSQLType()).toBe('numeric(18, 4)');

    const fxDiff = getTableConfig(payments).columns.find((c) => c.name === 'fx_difference_dop');
    expect(fxDiff?.getSQLType()).toBe('numeric(18, 4)');

    const isrRet = getTableConfig(foreignPaymentRecords).columns.find(
      (c) => c.name === 'isr_retained_dop',
    );
    expect(isrRet?.getSQLType()).toBe('numeric(18, 4)');
  });
});
