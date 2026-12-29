import { z } from 'zod';

export const FISCAL_SEQUENCE_TYPES = ['E31', 'E32', 'E33', 'E34', 'E41', 'E43', 'E44', 'E45', 'E46', 'E47'] as const;

export const uploadCertificateSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  alias: z.string().trim().min(2).max(80),
  subjectCn: z.string().trim().min(2).max(160),
  certificateBase64: z.string().trim().min(16, 'Debe enviar el certificado codificado en base64.'),
  passphrase: z.string().min(1, 'La contraseña del certificado es obligatoria.'),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha validFrom inválida.'),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha validTo inválida.'),
});

export const createFiscalSequenceSchema = z
  .object({
    companyId: z.string().min(1).default('default-company'),
    documentType: z.enum(FISCAL_SEQUENCE_TYPES),
    startNumber: z.coerce.number().int().min(1),
    endNumber: z.coerce.number().int().min(1),
    expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha de vencimiento inválida (YYYY-MM-DD).'),
  })
  .superRefine((data, ctx) => {
    if (data.startNumber > data.endNumber) {
      ctx.addIssue({
        code: 'custom',
        path: ['endNumber'],
        message: 'endNumber debe ser mayor o igual a startNumber.',
      });
    }
  });

export type UploadCertificateInput = z.input<typeof uploadCertificateSchema>;
export type CreateFiscalSequenceInput = z.input<typeof createFiscalSequenceSchema>;
