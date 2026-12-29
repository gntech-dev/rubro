import { normalizeDominicanId, validateDominicanTaxId } from '@rubro/locale-do';
import { z } from 'zod';

export const CUSTOMER_FISCAL_CLASSIFICATIONS = [
  'FINAL_CONSUMER',
  'CREDITO_FISCAL',
  'GUBERNAMENTAL',
  'REGIMEN_ESPECIAL',
  'EXPORTACION',
] as const;

export const DEFAULT_ECF_TYPE_CODES = ['E31', 'E32', 'E44', 'E45', 'E46'] as const;

export const createCustomerSchema = z
  .object({
    companyId: z.string().min(1).default('default-company'),
    legalName: z.string().trim().min(2, 'El nombre o razón social es obligatorio.').max(160),
    tradeName: z.string().trim().max(160).optional(),
    taxId: z.string().trim().optional(),
    fiscalClassification: z.enum(CUSTOMER_FISCAL_CLASSIFICATIONS).default('FINAL_CONSUMER'),
    defaultEcfType: z.enum(DEFAULT_ECF_TYPE_CODES).default('E32'),
    email: z.string().trim().email('Correo electrónico inválido.').optional(),
    phone: z.string().trim().max(32).optional(),
    address: z.string().trim().max(240).optional(),
    creditLimit: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Límite de crédito inválido.').default('0.00'),
    creditDays: z.coerce.number().int().min(0).max(365).default(0),
  })
  .superRefine((data, ctx) => {
    if (data.fiscalClassification === 'CREDITO_FISCAL' && (!data.taxId || data.taxId.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['taxId'],
        message: 'Los clientes con Crédito Fiscal (E31) requieren RNC o Cédula.',
      });
      return;
    }

    if (data.taxId && data.taxId.length > 0) {
      const check = validateDominicanTaxId(data.taxId);
      if (!check.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['taxId'],
          message: check.reason ?? 'RNC o Cédula inválida.',
        });
      }
    }
  })
  .transform((data) => {
    const normalized = data.taxId ? normalizeDominicanId(data.taxId) : undefined;
    const taxIdKind = normalized
      ? normalized.length === 9
        ? ('RNC' as const)
        : ('CEDULA' as const)
      : undefined;

    return {
      ...data,
      taxIdNormalized: normalized,
      taxIdKind,
    };
  });

export const updateCustomerSchema = z
  .object({
    legalName: z.string().trim().min(2).max(160).optional(),
    tradeName: z.string().trim().max(160).optional(),
    taxId: z.string().trim().optional(),
    fiscalClassification: z.enum(CUSTOMER_FISCAL_CLASSIFICATIONS).optional(),
    defaultEcfType: z.enum(DEFAULT_ECF_TYPE_CODES).optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().max(32).optional(),
    address: z.string().trim().max(240).optional(),
    creditLimit: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
    creditDays: z.coerce.number().int().min(0).max(365).optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.taxId && data.taxId.length > 0) {
      const check = validateDominicanTaxId(data.taxId);
      if (!check.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['taxId'],
          message: check.reason ?? 'RNC o Cédula inválida.',
        });
      }
    }
  });

export type CreateCustomerInput = z.input<typeof createCustomerSchema>;
export type CreateCustomerParsed = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.input<typeof updateCustomerSchema>;
