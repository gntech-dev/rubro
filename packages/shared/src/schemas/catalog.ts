import { z } from 'zod';

export const ITEM_TYPES = ['PRODUCT', 'SERVICE'] as const;
export const TAX_CATEGORIES = ['STANDARD', 'REDUCED', 'ZERO', 'EXEMPT'] as const;

const safeImageUrlSchema = z
  .string()
  .trim()
  .max(500, 'La URL de imagen no puede exceder 500 caracteres.')
  .refine(
    (value) =>
      value.startsWith('https://') ||
      value.startsWith('http://') ||
      (value.startsWith('/') && !value.startsWith('//')),
    'La URL de imagen debe comenzar con https://, http:// o una ruta relativa /.',
  );

export const createItemSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  sku: z.string().trim().min(1, 'El SKU es obligatorio.').max(64),
  barcode: z.string().trim().max(64).optional(),
  name: z.string().trim().min(2, 'El nombre del artículo es obligatorio.').max(160),
  description: z.string().trim().max(500).optional(),
  category: z.string().trim().max(80).optional(),
  imageUrl: safeImageUrlSchema.optional(),
  itemType: z.enum(ITEM_TYPES).default('PRODUCT'),
  unitOfMeasure: z.string().trim().min(1).max(24).default('UND'),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Precio unitario inválido.'),
  referenceCost: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Costo de referencia inválido.').default('0.00'),
  taxCategory: z.enum(TAX_CATEGORIES).default('STANDARD'),
  priceIncludesTax: z.boolean().default(false),
});

export const updateItemSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(500).optional(),
  barcode: z.string().trim().max(64).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  imageUrl: safeImageUrlSchema.nullable().optional(),
  unitOfMeasure: z.string().trim().min(1).max(24).optional(),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  referenceCost: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  taxCategory: z.enum(TAX_CATEGORIES).optional(),
  priceIncludesTax: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export type CreateItemInput = z.input<typeof createItemSchema>;
export type CreateItemParsed = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.input<typeof updateItemSchema>;
