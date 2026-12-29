import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  employeeLaborEvents,
  employees,
  payrollNovelties,
  payrollRunLines,
  payrollRuns,
} from '../src/index.js';

describe('@rubro/database Phase 4 payroll schemas', () => {
  it('defines HR and payroll tables', () => {
    expect(getTableConfig(employees).name).toBe('employees');
    expect(getTableConfig(payrollNovelties).name).toBe('payroll_novelties');
    expect(getTableConfig(payrollRuns).name).toBe('payroll_runs');
    expect(getTableConfig(payrollRunLines).name).toBe('payroll_run_lines');
    expect(getTableConfig(employeeLaborEvents).name).toBe('employee_labor_events');
  });

  it('uses NUMERIC(18,4) on salary and TSS/ISR columns', () => {
    const salary = getTableConfig(employees).columns.find(
      (c) => c.name === 'monthly_salary_dop',
    );
    expect(salary?.getSQLType()).toBe('numeric(18, 4)');

    const netPay = getTableConfig(payrollRunLines).columns.find((c) => c.name === 'net_pay_dop');
    expect(netPay?.getSQLType()).toBe('numeric(18, 4)');

    const employerCost = getTableConfig(payrollRuns).columns.find(
      (c) => c.name === 'total_employer_cost_dop',
    );
    expect(employerCost?.getSQLType()).toBe('numeric(18, 4)');
  });
});
