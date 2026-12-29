import { normalizeDominicanId, validateDominicanTaxId } from '@rubro/locale-do';
import { z } from 'zod';

export const SUPPLIER_TYPES = ['FORMAL', 'INFORMAL', 'FOREIGN'] as const;
export const ITBIS_RETENTION_OPTIONS = [0, 30, 75, 100] as const;
export const ISR_RETENTION_OPTIONS = [0, 2, 10, 15, 27] as const;

export const createSupplierSchema = z
  .object({
    companyId: z.string().min(1).default('default-company'),
    legalName: z.string().trim().min(2, 'La razón social del proveedor es obligatoria.').max(160),
    tradeName: z.string().trim().max(160).optional(),
    supplierType: z.enum(SUPPLIER_TYPES).default('FORMAL'),
    taxId: z.string().trim().optional(),
    email: z.string().trim().email('Correo electrónico inválido.').optional(),
    phone: z.string().trim().max(32).optional(),
    address: z.string().trim().max(240).optional(),
    paymentTermsDays: z.coerce.number().int().min(0).max(365).default(0),
    defaultItbisRetentionPercent: z.coerce
      .number()
      .refine((v) => (ITBIS_RETENTION_OPTIONS as readonly number[]).includes(v), {
        message: 'Retención ITBIS permitida: 0, 30, 75 o 100.',
      })
      .default(0),
    defaultIsrRetentionPercent: z.coerce
      .number()
      .refine((v) => (ISR_RETENTION_OPTIONS as readonly number[]).includes(v), {
        message: 'Retención ISR permitida: 0, 2, 10, 15 o 27.',
      })
      .default(0),
  })
  .superRefine((data, ctx) => {
    if (data.supplierType === 'FORMAL' && (!data.taxId || data.taxId.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['taxId'],
        message: 'Un proveedor FORMAL requiere RNC o Cédula dominicana válida.',
      });
      return;
    }

    if (data.supplierType !== 'FOREIGN' && data.taxId && data.taxId.length > 0) {
      const check = validateDominicanTaxId(data.taxId);
      if (!check.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['taxId'],
          message: check.reason ?? 'RNC o Cédula del proveedor inválida.',
        });
      }
    }
  })
  .transform((data) => {
    const taxIdNormalized =
      data.taxId && data.supplierType !== 'FOREIGN'
        ? normalizeDominicanId(data.taxId)
        : data.taxId;
    return {
      ...data,
      taxIdNormalized,
    };
  });

export const updateSupplierSchema = z.object({
  legalName: z.string().trim().min(2).max(160).optional(),
  tradeName: z.string().trim().max(160).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(32).optional(),
  address: z.string().trim().max(240).optional(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).optional(),
  defaultItbisRetentionPercent: z.coerce.number().min(0).max(100).optional(),
  defaultIsrRetentionPercent: z.coerce.number().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
});

export type CreateSupplierInput = z.input<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.input<typeof updateSupplierSchema>;
