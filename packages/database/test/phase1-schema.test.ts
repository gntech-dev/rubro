import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  customers,
  digitalCertificates,
  ecfSubmissions,
  fiscalSequences,
  formatFiscalSequenceNumber,
  invoiceLines,
  invoices,
  items,
  quoteLines,
  quotes,
} from '../src/index.js';

describe('@rubro/database Phase 1 schemas', () => {
  it('defines customers, catalog, fiscal, and sales tables', () => {
    expect(getTableConfig(customers).name).toBe('customers');
    expect(getTableConfig(items).name).toBe('items');
    expect(getTableConfig(digitalCertificates).name).toBe('digital_certificates');
    expect(getTableConfig(fiscalSequences).name).toBe('fiscal_sequences');
    expect(getTableConfig(ecfSubmissions).name).toBe('ecf_submissions');
    expect(getTableConfig(quotes).name).toBe('quotes');
    expect(getTableConfig(quoteLines).name).toBe('quote_lines');
    expect(getTableConfig(invoices).name).toBe('invoices');
    expect(getTableConfig(invoiceLines).name).toBe('invoice_lines');
  });

  it('uses NUMERIC(18,4) on monetary columns', () => {
    const itemPrice = getTableConfig(items).columns.find((c) => c.name === 'unit_price');
    expect(itemPrice?.getSQLType()).toBe('numeric(18, 4)');

    const invTotal = getTableConfig(invoices).columns.find((c) => c.name === 'grand_total');
    expect(invTotal?.getSQLType()).toBe('numeric(18, 4)');

    const creditLimit = getTableConfig(customers).columns.find((c) => c.name === 'credit_limit');
    expect(creditLimit?.getSQLType()).toBe('numeric(18, 4)');
  });

  it('formats e-CF (13 chars) and NCF B-series (11 chars) sequences', () => {
    expect(formatFiscalSequenceNumber('E31', 1)).toBe('E310000000001');
    expect(formatFiscalSequenceNumber('E34', 42)).toBe('E340000000042');
    expect(formatFiscalSequenceNumber('B01', 7)).toBe('B0100000007');
    expect(() => formatFiscalSequenceNumber('E31', 0)).toThrow();
  });
});
