import { z } from 'zod';

export const accountCategorySchema = z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']);
export const normalBalanceSchema = z.enum(['DEBIT', 'CREDIT']);
export const journalSourceTypeSchema = z.enum([
  'MANUAL',
  'SALE',
  'PURCHASE',
  'PAYMENT',
  'INVENTORY',
  'PAYROLL',
  'POS',
]);

export const createAccountSchema = z.object({
  companyId: z.string().min(1),
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  category: accountCategorySchema,
  normalBalance: normalBalanceSchema,
});

export const journalLineSchema = z.object({
  accountCode: z.string().trim().min(2).max(20),
  description: z.string().trim().max(240).optional(),
  debit: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  credit: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
});

export const createJournalEntrySchema = z.object({
  companyId: z.string().min(1),
  entryDate: z.string().min(10).max(32),
  sourceType: journalSourceTypeSchema.default('MANUAL'),
  referenceId: z.string().trim().max(64).optional(),
  description: z.string().trim().min(1).max(240),
  lines: z.array(journalLineSchema).min(2),
});

export const autoPostSaleSchema = z.object({
  companyId: z.string().min(1),
  entryDate: z.string().min(10).max(32),
  referenceId: z.string().trim().max(64).optional(),
  subtotal: z.string().regex(/^\d+(\.\d{1,4})?$/),
  taxTotal: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  isCash: z.boolean().default(false),
  cogsAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  description: z.string().trim().max(240).default('Asiento automático de venta'),
});

export const autoPostPurchaseSchema = z.object({
  companyId: z.string().min(1),
  entryDate: z.string().min(10).max(32),
  referenceId: z.string().trim().max(64).optional(),
  subtotal: z.string().regex(/^\d+(\.\d{1,4})?$/),
  taxTotal: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  itbisRetained: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  isrRetained: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  toInventory: z.boolean().default(true),
  description: z.string().trim().max(240).default('Asiento automático de compra'),
});

export const autoPostPaymentSchema = z.object({
  companyId: z.string().min(1),
  entryDate: z.string().min(10).max(32),
  referenceId: z.string().trim().max(64).optional(),
  direction: z.enum(['INCOMING', 'OUTGOING']),
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  isCash: z.boolean().default(false),
  description: z.string().trim().max(240).default('Asiento automático de pago'),
});

export const autoPostPayrollSchema = z.object({
  companyId: z.string().min(1),
  entryDate: z.string().min(10).max(32),
  referenceId: z.string().trim().max(64).optional(),
  grossTotal: z.string().regex(/^\d+(\.\d{1,4})?$/),
  employeeTssTotal: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  isrWithheldTotal: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  employerTssTotal: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
  description: z.string().trim().max(240).default('Asiento automático de nómina'),
});

export const openCashRegisterSchema = z.object({
  companyId: z.string().min(1),
  registerCode: z.string().trim().min(1).max(32),
  cashierName: z.string().trim().min(1).max(100),
  openingCashDop: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
});

export const posCheckoutLineSchema = z.object({
  itemId: z.string().uuid().optional(),
  priceIncludesTax: z.boolean().optional(),
  sku: z.string().trim().max(64).optional(),
  name: z.string().trim().min(1).max(160),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1'),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/),
  discountAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  taxRatePercent: z.string().regex(/^\d+(\.\d{1,4})?$/).default('18'),
});

export const posPaymentSplitSchema = z.object({
  method: z.enum(['CASH', 'CARD', 'TRANSFER']),
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
});

export const posCheckoutSchema = z.object({
  fiscalKind: z.enum(['CONSUMPTION', 'CREDIT', 'SPECIAL', 'GOVERNMENT']).optional(),
  heldCartId: z.string().uuid().optional(),
  warehouseId: z.string().uuid().optional(),
  customerId: z.string().uuid().nullable().optional(),
  companyId: z.string().min(1),
  sessionId: z.string().min(1),
  paymentMethod: z.enum(['CASH', 'CARD', 'TRANSFER', 'MIXED']).default('CASH'),
  payments: z.array(posPaymentSplitSchema).min(2).max(6).optional(),
  amountTendered: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  discountReason: z.string().trim().max(240).optional(),
  companyName: z.string().trim().max(120).default('Rubro Demo SRL'),
  rnc: z.string().trim().max(20).default('130123456'),
  items: z.array(posCheckoutLineSchema).min(1),
});

export const closeCashRegisterSchema = z.object({
  countedCashDop: z.string().regex(/^\d+(\.\d{1,4})?$/),
  notes: z.string().trim().max(300).optional(),
});

export const holdCartSchema = z.object({
  sessionId: z.string().uuid(),
  replaceId: z.string().uuid().optional(),
  label: z.string().trim().min(1).max(80),
  customerId: z.string().uuid().optional(),
  warehouseId: z.string().uuid().optional(),
  discountReason: z.string().trim().max(240).optional(),
  lines: z.array(z.object({
    itemId: z.string().uuid(),
    quantity: z.number().int().positive().max(999999),
    discount: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).optional(),
  })).min(1).max(500).refine(lines => new Set(lines.map(l => l.itemId)).size === lines.length),
});
