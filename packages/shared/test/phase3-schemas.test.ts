import { describe, expect, it } from 'vitest';
import {
  createTreasuryAccountSchema,
  dgiiReportQuerySchema,
  gatewayPaymentIntentSchema,
  importBankStatementSchema,
  issueSpecialEcfSchema,
  recordForeignPaymentSchema,
  recordPaymentSchema,
  voidFiscalDocumentSchema,
} from '../src/index.js';

describe('@rubro/shared Phase 3 schemas', () => {
  it('validates treasury account, payment, and bank statement import', () => {
    expect(
      createTreasuryAccountSchema.parse({
        companyId: 'comp-1',
        code: 'BAN-DOP-01',
        name: 'Cuenta Corriente Popular DOP',
        accountType: 'BANK',
        currency: 'DOP',
        openingBalance: '50000.00',
      }).accountType,
    ).toBe('BANK');

    expect(
      recordPaymentSchema.parse({
        companyId: 'comp-1',
        treasuryAccountId: 'acc-1',
        direction: 'INCOMING',
        method: 'BANK_TRANSFER_ACH',
        currency: 'USD',
        exchangeRate: '61.50',
        amount: '100.00',
        paymentDate: '2026-06-20',
        allocations: [
          {
            documentType: 'INVOICE',
            documentId: 'inv-1',
            amountApplied: '100.00',
          },
        ],
      }).method,
    ).toBe('BANK_TRANSFER_ACH');

    expect(
      importBankStatementSchema.parse({
        companyId: 'comp-1',
        treasuryAccountId: 'acc-1',
        format: 'CSV',
        content: 'date,amount\n2026-06-20,100.00',
        periodLabel: '2026-06',
      }).format,
    ).toBe('CSV');
  });

  it('validates gateway intents, E41/E43, 608 voids, 609 foreign payments, and report queries', () => {
    expect(
      gatewayPaymentIntentSchema.parse({
        provider: 'AZUL',
        companyId: 'comp-1',
        invoiceId: 'inv-1',
        amount: '1180.00',
        orderNumber: 'ORD-001',
      }).provider,
    ).toBe('AZUL');

    expect(
      issueSpecialEcfSchema.parse({
        companyId: 'comp-1',
        documentType: 'E41',
        expenseType606: '09',
        vendorName: 'Suplidor Informal',
        lines: [{ description: 'Insumos', unitCost: '2500.00' }],
      }).documentType,
    ).toBe('E41');

    expect(
      voidFiscalDocumentSchema.parse({
        companyId: 'comp-1',
        documentType: 'E31',
        ncf: 'E310000000099',
        voidDate: '2026-06-15',
        voidReasonCode: '04',
      }).voidReasonCode,
    ).toBe('04');

    expect(
      recordForeignPaymentSchema.parse({
        companyId: 'comp-1',
        beneficiaryName: 'Cloud Vendor LLC',
        countryIso3: 'USA',
        serviceType: 'SaaS',
        paymentDate: '2026-06-25',
        grossAmount: '1000.00',
      }).isrRetentionRatePercent,
    ).toBe('27.0000');

    expect(dgiiReportQuerySchema.safeParse({ companyId: 'comp-1', period: '2026-06' }).success).toBe(
      false,
    );
    expect(dgiiReportQuerySchema.safeParse({ companyId: 'comp-1', period: '202606' }).success).toBe(
      true,
    );
  });
});
