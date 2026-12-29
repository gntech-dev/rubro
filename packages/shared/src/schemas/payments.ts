import { z } from 'zod';
import { currencyCodeSchema } from './common.js';

export const treasuryAccountTypeSchema = z.enum(['BANK', 'PETTY_CASH']);

export const createTreasuryAccountSchema = z.object({
  companyId: z.string().min(1),
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(120),
  accountType: treasuryAccountTypeSchema,
  bankName: z.string().trim().max(120).optional(),
  accountNumberMasked: z.string().trim().max(32).optional(),
  currency: currencyCodeSchema.default('DOP'),
  openingBalance: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
});

export type CreateTreasuryAccountInput = z.infer<typeof createTreasuryAccountSchema>;

export const paymentDirectionSchema = z.enum(['INCOMING', 'OUTGOING']);

export const paymentMethodSchema = z.enum([
  'CASH',
  'BANK_TRANSFER_ACH',
  'BANK_TRANSFER_LBTR',
  'CHECK',
  'CARD',
  'AZUL',
  'CARDNET',
  'CREDIT_NOTE',
  'ADVANCE',
]);

export const paymentAllocationSchema = z.object({
  documentType: z.enum(['INVOICE', 'SUPPLIER_BILL', 'CREDIT_NOTE', 'ADVANCE']),
  documentId: z.string().min(1),
  amountApplied: z.string().regex(/^\d+(\.\d{1,4})?$/),
  creditNoteId: z.string().min(1).optional(),
});

export const recordPaymentSchema = z.object({
  companyId: z.string().min(1),
  treasuryAccountId: z.string().min(1),
  direction: paymentDirectionSchema,
  counterpartyId: z.string().min(1).optional(),
  method: paymentMethodSchema,
  currency: currencyCodeSchema.default('DOP'),
  exchangeRate: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1.0000'),
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  paymentDate: z.string().min(10).max(32),
  reference: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  isAdvance: z.boolean().default(false),
  allocations: z.array(paymentAllocationSchema).default([]),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const importBankStatementSchema = z.object({
  companyId: z.string().min(1),
  treasuryAccountId: z.string().min(1),
  format: z.enum(['CSV', 'OFX']),
  content: z.string().min(1),
  periodLabel: z.string().trim().min(1).max(32),
});

export type ImportBankStatementInput = z.infer<typeof importBankStatementSchema>;

export const gatewayPaymentIntentSchema = z.object({
  provider: z.enum(['AZUL', 'CARDNET']),
  companyId: z.string().min(1),
  invoiceId: z.string().min(1),
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  currency: currencyCodeSchema.default('DOP'),
  orderNumber: z.string().trim().min(1).max(64),
  returnUrl: z.string().url().optional(),
});

export type GatewayPaymentIntentInput = z.infer<typeof gatewayPaymentIntentSchema>;

export const dgiiExpenseType606Schema = z.enum([
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
]);

export const specialEcfLineSchema = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1'),
  unitCost: z.string().regex(/^\d+(\.\d{1,4})?$/),
  taxCategory: z.enum(['STANDARD', 'REDUCED', 'ZERO', 'EXEMPT']).default('STANDARD'),
});

export const issueSpecialEcfSchema = z.object({
  companyId: z.string().min(1),
  documentType: z.enum(['E41', 'E43']),
  expenseType606: dgiiExpenseType606Schema,
  supplierId: z.string().min(1).optional(),
  vendorName: z.string().trim().max(160).optional(),
  vendorTaxId: z.string().trim().max(20).optional(),
  issueDate: z.string().min(10).max(32).optional(),
  currency: currencyCodeSchema.default('DOP'),
  exchangeRate: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1.0000'),
  itbisRetentionPercent: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  isrRetentionPercent: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  notes: z.string().trim().max(500).optional(),
  lines: z.array(specialEcfLineSchema).min(1),
});

export type IssueSpecialEcfInput = z.infer<typeof issueSpecialEcfSchema>;

export const dgiiVoidReasonCodeSchema = z.enum([
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
]);

export const voidFiscalDocumentSchema = z.object({
  companyId: z.string().min(1),
  documentType: z.string().trim().min(2).max(4),
  ncf: z.string().trim().min(11).max(13),
  voidDate: z.string().min(10).max(32),
  voidReasonCode: dgiiVoidReasonCodeSchema,
  notes: z.string().trim().max(500).optional(),
});

export type VoidFiscalDocumentInput = z.infer<typeof voidFiscalDocumentSchema>;

export const recordForeignPaymentSchema = z.object({
  companyId: z.string().min(1),
  supplierId: z.string().min(1).optional(),
  beneficiaryName: z.string().trim().min(1).max(160),
  beneficiaryTaxId: z.string().trim().max(40).optional(),
  countryIso3: z.string().trim().length(3),
  serviceType: z.string().trim().min(1).max(120),
  paymentDate: z.string().min(10).max(32),
  currency: currencyCodeSchema.default('USD'),
  exchangeRate: z.string().regex(/^\d+(\.\d{1,4})?$/).default('60.0000'),
  grossAmount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  isrRetentionRatePercent: z.string().regex(/^\d+(\.\d{1,4})?$/).default('27.0000'),
  e47Number: z.string().trim().max(13).optional(),
});

export type RecordForeignPaymentInput = z.infer<typeof recordForeignPaymentSchema>;

export const dgiiReportQuerySchema = z.object({
  companyId: z.string().min(1),
  period: z.string().regex(/^\d{6}$/, 'El período debe tener formato YYYYMM'),
});

export type DgiiReportQuery = z.infer<typeof dgiiReportQuerySchema>;
