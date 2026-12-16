import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  auditLogs,
  branches,
  buildInitialDoSeedParameters,
  companies,
  memberships,
  payrollParameters,
  taxParameters,
  users,
  warehouses,
} from '../src/index.js';

describe('@rubro/database schema and seeds', () => {
  it('defines multi-tenant identity tables and audit trail', () => {
    expect(getTableConfig(companies).name).toBe('companies');
    expect(getTableConfig(branches).name).toBe('branches');
    expect(getTableConfig(warehouses).name).toBe('warehouses');
    expect(getTableConfig(memberships).name).toBe('memberships');
    expect(getTableConfig(auditLogs).name).toBe('audit_logs');
    expect(getTableConfig(users).name).toBe('users');
  });

  it('uses NUMERIC(18,4) for tax and payroll parameters', () => {
    const taxCfg = getTableConfig(taxParameters);
    const rateCol = taxCfg.columns.find((c) => c.name === 'rate_percent');
    expect(rateCol?.getSQLType()).toBe('numeric(18, 4)');

    const payrollCfg = getTableConfig(payrollParameters);
    const numCol = payrollCfg.columns.find((c) => c.name === 'numeric_value');
    expect(numCol?.getSQLType()).toBe('numeric(18, 4)');
  });

  it('builds consistent RD statutory seed parameters', () => {
    const { taxRows, payrollRows } = buildInitialDoSeedParameters();
    expect(taxRows.some((r) => r.parameterKey === 'ITBIS_STANDARD' && r.ratePercent === '18.0000')).toBe(
      true,
    );
    expect(taxRows.filter((r) => r.taxCategory === 'ISR_SALARY')).toHaveLength(4);

    const smn2026 = payrollRows.find(
      (r) => r.parameterKey === 'TSS_SMN_MONTHLY' && r.effectiveFrom === '2026-02-01',
    );
    expect(smn2026?.numericValue).toBe('23223.0000');
  });
});
