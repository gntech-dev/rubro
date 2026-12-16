import { z } from 'zod';

export const DEFAULT_TIMEZONE = 'America/Santo_Domingo';
export const DEFAULT_LOCALE = 'es-DO';

export const CURRENCY_CODES = ['DOP', 'USD'] as const;
export const currencyCodeSchema = z.enum(CURRENCY_CODES);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const problemDetailsSchema = z.object({
  type: z.string().default('about:blank'),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
});

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
