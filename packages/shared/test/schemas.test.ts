import { describe, expect, it } from 'vitest';
import { createCompanySchema, paginationQuerySchema } from '../src/index.js';

describe('@rubro/shared schemas', () => {
  it('accepts valid Dominican company payload with RNC or Cedula', () => {
    const parsed = createCompanySchema.parse({
      legalName: 'Ferretería Quisqueya SRL',
      taxId: '1-01-00157-7',
    });

    expect(parsed.taxIdNormalized).toBe('101001577');
    expect(parsed.defaultCurrency).toBe('DOP');
    expect(parsed.timezone).toBe('America/Santo_Domingo');
  });

  it('rejects invalid RNC check digit', () => {
    const result = createCompanySchema.safeParse({
      legalName: 'Empresa Inválida SRL',
      taxId: '1-01-00157-8',
    });

    expect(result.success).toBe(false);
  });

  it('applies pagination defaults', () => {
    const query = paginationQuerySchema.parse({});
    expect(query.page).toBe(1);
    expect(query.pageSize).toBe(20);
  });
});
