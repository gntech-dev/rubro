import { z } from 'zod';
import { currencyCodeSchema } from './common.js';
import { ITEM_TYPES, TAX_CATEGORIES } from './catalog.js';

export const INVOICE_DOCUMENT_TYPES = [
  'E31',
  'E32',
  'E33',
  'E34',
  'B01',
  'B02',
  'B03',
  'B04',
  'B14',
  'B15',
] as const;

export const salesLineInputSchema = z.object({
  itemId: z.string().optional(),
  name: z.string().trim().min(1, 'El nombre del ítem es obligatorio.').max(160),
  description: z.string().trim().max(500).optional(),
  itemType: z.enum(ITEM_TYPES).default('PRODUCT'),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Cantidad inválida.'),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Precio unitario inválido.'),
  discountRatePercent: z.string().regex(/^\d+(\.\d{1,2})?$/).default('0'),
  taxCategory: z.enum(TAX_CATEGORIES).default('STANDARD'),
  priceIncludesTax: z.boolean().default(false),
});

export const createQuoteSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  customerId: z.string().min(1, 'Debe indicar el cliente.'),
  currency: currencyCodeSchema.default('DOP'),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
  notes: z.string().max(1000).optional(),
  lines: z.array(salesLineInputSchema).min(1, 'Debe incluir al menos una línea.'),
});

export const createInvoiceSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  customerId: z.string().optional(),
  documentType: z.enum(['E31', 'E32', 'B01', 'B02', 'B14', 'B15']).default('E32'),
  currency: currencyCodeSchema.default('DOP'),
  exchangeRate: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1.0000'),
  paymentType: z.enum(['1', '2', '3']).default('1'),
  notes: z.string().max(1000).optional(),
  lines: z.array(salesLineInputSchema).min(1, 'Debe incluir al menos una línea.'),
});

export const createCreditNoteSchema = z.object({
  modificationCode: z.enum(['1', '2', '3', '4', '5']).default('1'),
  reason: z.string().trim().min(5, 'Indique el motivo de la Nota de Crédito.').max(300),
  lines: z.array(salesLineInputSchema).min(1).optional(),
});

export type SalesLineInput = z.input<typeof salesLineInputSchema>;
export type CreateQuoteInput = z.input<typeof createQuoteSchema>;
export type CreateInvoiceInput = z.input<typeof createInvoiceSchema>;
export type CreateCreditNoteInput = z.input<typeof createCreditNoteSchema>;
