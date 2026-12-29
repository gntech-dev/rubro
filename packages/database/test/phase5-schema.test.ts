import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  chartOfAccounts,
  journalEntries,
  journalEntryLines,
  posCashSessions,
  posReceipts,
} from '../src/index.js';

describe('@rubro/database Phase 5 accounting & POS schemas', () => {
  it('defines accounting-lite and POS tables', () => {
    expect(getTableConfig(chartOfAccounts).name).toBe('chart_of_accounts');
    expect(getTableConfig(journalEntries).name).toBe('journal_entries');
    expect(getTableConfig(journalEntryLines).name).toBe('journal_entry_lines');
    expect(getTableConfig(posCashSessions).name).toBe('pos_cash_sessions');
    expect(getTableConfig(posReceipts).name).toBe('pos_receipts');
  });

  it('uses NUMERIC(18,4) on debit, credit, and POS cash columns', () => {
    const debit = getTableConfig(journalEntryLines).columns.find((c) => c.name === 'debit');
    expect(debit?.getSQLType()).toBe('numeric(18, 4)');

    const totalDebit = getTableConfig(journalEntries).columns.find((c) => c.name === 'total_debit');
    expect(totalDebit?.getSQLType()).toBe('numeric(18, 4)');

    const expectedCash = getTableConfig(posCashSessions).columns.find(
      (c) => c.name === 'expected_cash_dop',
    );
    expect(expectedCash?.getSQLType()).toBe('numeric(18, 4)');
  });
});
