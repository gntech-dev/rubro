import { describe, expect, it } from 'vitest';
import {
  createFiscalSequenceSchema,
  createInvoiceSchema,
  updateFiscalSequenceSchema,
} from '../src/index.js';

describe('@rubro/shared manual NCF series B & e-CF ranges', () => {
  it('accepts numeric B01/B02 ranges and full NCF startNcf/endNcf ranges', () => {
    const numericB01 = createFiscalSequenceSchema.parse({
      companyId: 'cmp-1',
      documentType: 'B01',
      startNumber: 1,
      endNumber: 500,
      currentNumber: 25,
      authorizationNumber: 'DGII-2026-001',
      expiresAt: '2027-12-31',
    });
    expect(numericB01.documentType).toBe('B01');
    expect(numericB01.currentNumber).toBe(25);

    const ncfRange = createFiscalSequenceSchema.parse({
      companyId: 'cmp-1',
      startNcf: 'B0200000100',
      endNcf: 'B0200000500',
      expiresAt: '2027-12-31',
    });
    expect(ncfRange.startNcf).toBe('B0200000100');

    expect(
      updateFiscalSequenceSchema.parse({
        endNumber: 600,
        alertThreshold: 20,
      }).endNumber,
    ).toBe(600);
  });

  it('rejects mismatched prefixes, inverted ranges, and invalid currentNumber', () => {
    expect(
      createFiscalSequenceSchema.safeParse({
        startNcf: 'B0100000001',
        endNcf: 'B0200000050',
        expiresAt: '2027-12-31',
      }).success,
    ).toBe(false);

    expect(
      createFiscalSequenceSchema.safeParse({
        documentType: 'B01',
        startNumber: 100,
        endNumber: 50,
        expiresAt: '2027-12-31',
      }).success,
    ).toBe(false);

    expect(
      createFiscalSequenceSchema.safeParse({
        documentType: 'B01',
        startNumber: 10,
        endNumber: 50,
        currentNumber: 5,
        expiresAt: '2027-12-31',
      }).success,
    ).toBe(false);

    expect(
      createInvoiceSchema.parse({
        documentType: 'B01',
        lines: [{ name: 'Servicio', quantity: '1', unitPrice: '1000.00' }],
      }).documentType,
    ).toBe('B01');
  });
});
