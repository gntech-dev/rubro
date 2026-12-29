import { describe, expect, it } from 'vitest';
import {
  createCreditNoteSchema,
  createCustomerSchema,
  createFiscalSequenceSchema,
  createInvoiceSchema,
  createItemSchema,
} from '../src/index.js';

describe('@rubro/shared Phase 1 schemas', () => {
  it('validates CREDITO_FISCAL customer requires valid RNC/Cedula', () => {
    const missing = createCustomerSchema.safeParse({
      legalName: 'Cliente Sin RNC SRL',
      fiscalClassification: 'CREDITO_FISCAL',
      defaultEcfType: 'E31',
    });
    expect(missing.success).toBe(false);

    const valid = createCustomerSchema.parse({
      legalName: 'Distribuidora Cibao SRL',
      taxId: '1-01-00157-7',
      fiscalClassification: 'CREDITO_FISCAL',
      defaultEcfType: 'E31',
      creditLimit: '50000.00',
      creditDays: 30,
    });
    expect(valid.taxIdNormalized).toBe('101001577');
    expect(valid.taxIdKind).toBe('RNC');
  });

  it('validates catalog items, fiscal sequences, invoices, and credit notes', () => {
    expect(
      createItemSchema.parse({
        sku: 'SKU-001',
        name: 'Cemento Gris 42.5kg',
        unitPrice: '520.00',
        taxCategory: 'STANDARD',
      }).itemType,
    ).toBe('PRODUCT');

    expect(
      createFiscalSequenceSchema.safeParse({
        documentType: 'E31',
        startNumber: 10,
        endNumber: 5,
        expiresAt: '2027-12-31',
      }).success,
    ).toBe(false);

    expect(
      createInvoiceSchema.parse({
        documentType: 'E31',
        lines: [{ name: 'Servicio Técnico', quantity: '1', unitPrice: '2500.00' }],
      }).currency,
    ).toBe('DOP');

    expect(
      createCreditNoteSchema.parse({
        modificationCode: '1',
        reason: 'Anulación por error en monto',
      }).modificationCode,
    ).toBe('1');
  });
});
