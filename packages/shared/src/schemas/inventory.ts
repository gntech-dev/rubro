import { z } from 'zod';

export const createWarehouseSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  branchId: z.string().min(1).default('main-branch'),
  code: z.string().trim().min(1, 'El código de almacén es obligatorio.').max(24),
  name: z.string().trim().min(2, 'El nombre de almacén es obligatorio.').max(120),
  isDefault: z.boolean().default(false),
});

export const stockAdjustmentSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  warehouseId: z.string().min(1, 'Debe indicar el almacén.'),
  itemId: z.string().min(1, 'Debe indicar el artículo.'),
  movementType: z.enum(['ADJUSTMENT_IN', 'ADJUSTMENT_OUT']),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Cantidad inválida.'),
  unitCost: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Costo unitario inválido.').optional(),
  lotCode: z.string().trim().max(64).optional(),
  expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de vencimiento inválida.').optional(),
  reason: z.string().trim().min(3, 'Debe indicar el motivo del ajuste.').max(240),
});

export const stockTransferSchema = z
  .object({
    companyId: z.string().min(1).default('default-company'),
    fromWarehouseId: z.string().min(1, 'Debe indicar el almacén de origen.'),
    toWarehouseId: z.string().min(1, 'Debe indicar el almacén de destino.'),
    notes: z.string().trim().max(300).optional(),
    lines: z
      .array(
        z.object({
          itemId: z.string().min(1),
          quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Cantidad inválida.'),
          lotCode: z.string().trim().max(64).optional(),
        }),
      )
      .min(1, 'Debe incluir al menos una línea de transferencia.'),
  })
  .superRefine((data, ctx) => {
    if (data.fromWarehouseId === data.toWarehouseId) {
      ctx.addIssue({
        code: 'custom',
        path: ['toWarehouseId'],
        message: 'El almacén de destino debe ser distinto al de origen.',
      });
    }
  });

export const setMinStockSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  warehouseId: z.string().min(1),
  itemId: z.string().min(1),
  minStockLevel: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Stock mínimo inválido.'),
});

export type CreateWarehouseInput = z.input<typeof createWarehouseSchema>;
export type StockAdjustmentInput = z.input<typeof stockAdjustmentSchema>;
export type StockTransferInput = z.input<typeof stockTransferSchema>;
export type SetMinStockInput = z.input<typeof setMinStockSchema>;
