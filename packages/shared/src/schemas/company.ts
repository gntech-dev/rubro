import { normalizeDominicanId, validateDominicanTaxId } from '@rubro/locale-do';
import { z } from 'zod';
import { currencyCodeSchema, DEFAULT_TIMEZONE } from './common.js';

export const TAX_REGIMES = ['ORDINARIO', 'RST_INGRESOS', 'RST_COMPRAS', 'EXENTO'] as const;

export const createCompanySchema = z
  .object({
    legalName: z.string().trim().min(3, 'La razón social debe tener al menos 3 caracteres.').max(160),
    tradeName: z.string().trim().min(2).max(160).optional(),
    taxId: z.string().trim().min(9, 'Ingrese un RNC (9 dígitos) o Cédula (11 dígitos) válido.'),
    taxRegime: z.enum(TAX_REGIMES).default('ORDINARIO'),
    defaultCurrency: currencyCodeSchema.default('DOP'),
    timezone: z.string().trim().default(DEFAULT_TIMEZONE),
    electronicInvoicingEnabled: z.boolean().default(true),
    mainBranchName: z.string().trim().min(2).max(100).default('Sede Principal'),
    mainWarehouseName: z.string().trim().min(2).max(100).default('Almacén General'),
  })
  .superRefine((data, ctx) => {
    const check = validateDominicanTaxId(data.taxId);
    if (!check.valid) {
      ctx.addIssue({
        code: 'custom',
        path: ['taxId'],
        message: check.reason ?? 'RNC o Cédula dominicana inválida.',
      });
    }
  })
  .transform((data) => ({
    ...data,
    taxIdNormalized: normalizeDominicanId(data.taxId),
  }));

export type CreateCompanyInput = z.input<typeof createCompanySchema>;
export type CreateCompanyParsed = z.infer<typeof createCompanySchema>;

export const validateTaxIdRequestSchema = z.object({
  taxId: z.string().trim().min(1, 'Debe indicar un RNC o Cédula.'),
});

export type ValidateTaxIdRequest = z.infer<typeof validateTaxIdRequestSchema>;
