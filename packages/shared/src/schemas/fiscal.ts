import { z } from 'zod';

export const FISCAL_SEQUENCE_TYPES = [
  'E31',
  'E32',
  'E33',
  'E34',
  'E41',
  'E43',
  'E44',
  'E45',
  'E46',
  'E47',
  'B01',
  'B02',
  'B03',
  'B04',
  'B11',
  'B13',
  'B14',
  'B15',
  'B16',
  'B17',
] as const;

export const uploadCertificateSchema = z.object({
  companyId: z.string().min(1).default('default-company'),
  alias: z.string().trim().min(2).max(80),
  subjectCn: z.string().trim().min(2).max(160),
  certificateBase64: z.string().trim().min(16, 'Debe enviar el certificado codificado en base64.'),
  passphrase: z.string().min(1, 'La contraseña del certificado es obligatoria.'),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha validFrom inválida.'),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha validTo inválida.'),
});

function parseRangeToken(raw: string): { prefix: string; seq: number; isElectronic: boolean } | null {
  const normalized = raw.replace(/[\s-]+/g, '').toUpperCase();
  const eMatch = /^(E(?:31|32|33|34|41|43|44|45|46|47))(\d{10})$/.exec(normalized);
  if (eMatch) {
    return { prefix: eMatch[1]!, seq: Number(eMatch[2]!), isElectronic: true };
  }
  const bMatch = /^(B(?:01|02|03|04|11|13|14|15|16|17))(\d{8})$/.exec(normalized);
  if (bMatch) {
    return { prefix: bMatch[1]!, seq: Number(bMatch[2]!), isElectronic: false };
  }
  return null;
}

export const createFiscalSequenceSchema = z
  .object({
    companyId: z.string().min(1).default('default-company'),
    documentType: z.enum(FISCAL_SEQUENCE_TYPES).optional(),
    startNumber: z.coerce.number().int().min(1).optional(),
    endNumber: z.coerce.number().int().min(1).optional(),
    startNcf: z.string().trim().min(11).max(16).optional(),
    endNcf: z.string().trim().min(11).max(16).optional(),
    currentNumber: z.coerce.number().int().min(0).optional(),
    authorizationNumber: z.string().trim().max(64).optional(),
    alertThreshold: z.coerce.number().int().min(0).max(100000).default(10),
    expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha de vencimiento inválida (YYYY-MM-DD).'),
  })
  .superRefine((data, ctx) => {
    const hasNcfRange = Boolean(data.startNcf || data.endNcf);
    let resolvedType = data.documentType;
    let resolvedStart = data.startNumber;
    let resolvedEnd = data.endNumber;

    if (hasNcfRange) {
      if (!data.startNcf || !data.endNcf) {
        ctx.addIssue({
          code: 'custom',
          path: ['endNcf'],
          message: 'Si ingresa un rango por NCF, debe indicar tanto startNcf como endNcf.',
        });
        return;
      }

      const startParsed = parseRangeToken(data.startNcf);
      const endParsed = parseRangeToken(data.endNcf);
      if (!startParsed) {
        ctx.addIssue({
          code: 'custom',
          path: ['startNcf'],
          message: 'startNcf inválido (ej. B0100000001 o E310000000001).',
        });
        return;
      }
      if (!endParsed) {
        ctx.addIssue({
          code: 'custom',
          path: ['endNcf'],
          message: 'endNcf inválido (ej. B0100000500 o E310000000500).',
        });
        return;
      }
      if (startParsed.prefix !== endParsed.prefix) {
        ctx.addIssue({
          code: 'custom',
          path: ['endNcf'],
          message: `startNcf (${startParsed.prefix}) y endNcf (${endParsed.prefix}) deben tener el mismo tipo de comprobante.`,
        });
        return;
      }
      if (data.documentType && data.documentType !== startParsed.prefix) {
        ctx.addIssue({
          code: 'custom',
          path: ['documentType'],
          message: `documentType (${data.documentType}) no coincide con el prefijo ${startParsed.prefix}.`,
        });
        return;
      }

      resolvedType = startParsed.prefix as (typeof FISCAL_SEQUENCE_TYPES)[number];
      resolvedStart = startParsed.seq;
      resolvedEnd = endParsed.seq;
    } else {
      if (!resolvedType) {
        ctx.addIssue({
          code: 'custom',
          path: ['documentType'],
          message: 'Debe indicar documentType o proveer startNcf y endNcf.',
        });
        return;
      }
      if (resolvedStart === undefined || resolvedEnd === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['startNumber'],
          message: 'Debe indicar startNumber y endNumber, o bien startNcf y endNcf.',
        });
        return;
      }
    }

    const isElectronic = resolvedType.startsWith('E');
    const maxAllowed = isElectronic ? 9_999_999_999 : 99_999_999;

    if (resolvedStart > maxAllowed || resolvedEnd > maxAllowed) {
      ctx.addIssue({
        code: 'custom',
        path: ['endNumber'],
        message: isElectronic
          ? 'Los comprobantes e-CF (serie E) admiten hasta 10 dígitos secuenciales.'
          : 'Los comprobantes NCF (serie B) admiten hasta 8 dígitos secuenciales.',
      });
    }

    if (resolvedStart > resolvedEnd) {
      ctx.addIssue({
        code: 'custom',
        path: ['endNumber'],
        message: 'endNumber debe ser mayor o igual a startNumber.',
      });
    }

    if (data.currentNumber !== undefined && data.currentNumber !== 0) {
      if (data.currentNumber < resolvedStart - 1 || data.currentNumber > resolvedEnd) {
        ctx.addIssue({
          code: 'custom',
          path: ['currentNumber'],
          message: `currentNumber debe estar entre ${resolvedStart - 1} y ${resolvedEnd}.`,
        });
      }
    }
  });

export const updateFiscalSequenceSchema = z.object({
  endNumber: z.coerce.number().int().min(1).optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha de vencimiento inválida (YYYY-MM-DD).').optional(),
  isActive: z.boolean().optional(),
  alertThreshold: z.coerce.number().int().min(0).max(100000).optional(),
  authorizationNumber: z.string().trim().max(64).optional(),
});

export type UploadCertificateInput = z.input<typeof uploadCertificateSchema>;
export type CreateFiscalSequenceInput = z.input<typeof createFiscalSequenceSchema>;
export type UpdateFiscalSequenceInput = z.input<typeof updateFiscalSequenceSchema>;
