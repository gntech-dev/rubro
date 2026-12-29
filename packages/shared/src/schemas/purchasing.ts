import { z } from 'zod';
import { TAX_CATEGORIES } from './catalog.js';
import { currencyCodeSchema } from './common.js';

export const purchaseOrderLineInputSchema = z.object({
  itemId: z.string().min(1, 'Debe indicar el artículo.'),
  name: z.string().trim().min(1).max(160),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Cantidad inválida.'),
  unitCost: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Costo unitario inválido.'),
  taxCategory: z.enum(TAX_CATEGORIES).default('STANDARD'),
});

export const createPurchaseOrderSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  supplierId: z.string().min(1, 'Debe indicar el proveedor.'),
  warehouseId: z.string().min(1, 'Debe indicar el almacén receptor.'),
  currency: currencyCodeSchema.default('DOP'),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(500).optional(),
  lines: z.array(purchaseOrderLineInputSchema).min(1, 'Debe incluir al menos una línea.'),
});

export const receiveGoodsSchema = z.object({
  warehouseId: z.string().min(1).optional(),
  notes: z.string().trim().max(300).optional(),
  lines: z
    .array(
      z.object({
        lineNumber: z.coerce.number().int().min(1),
        quantityReceived: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Cantidad recibida inválida.'),
        unitCost: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
        lotCode: z.string().trim().max(64).optional(),
        expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }),
    )
    .min(1, 'Debe registrar al menos una línea recibida.'),
});

export const createSupplierBillSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  supplierId: z.string().min(1, 'Debe indicar el proveedor.'),
  purchaseOrderId: z.string().optional(),
  vendorFiscalSequence: z.string().trim().max(20).optional(),
  currency: currencyCodeSchema.default('DOP'),
  priceTolerancePercent: z.string().regex(/^\d+(\.\d{1,2})?$/).default('0'),
  itbisRetentionPercent: z.coerce.number().min(0).max(100).optional(),
  isrRetentionPercent: z.coerce.number().min(0).max(100).optional(),
  lines: z
    .array(
      z.object({
        poLineNumber: z.coerce.number().int().min(1).optional(),
        itemId: z.string().optional(),
        name: z.string().trim().min(1).max(160),
        quantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
        unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/),
        taxCategory: z.enum(TAX_CATEGORIES).default('STANDARD'),
      }),
    )
    .min(1),
});

export type CreatePurchaseOrderInput = z.input<typeof createPurchaseOrderSchema>;
export type ReceiveGoodsInput = z.input<typeof receiveGoodsSchema>;
export type CreateSupplierBillInput = z.input<typeof createSupplierBillSchema>;
