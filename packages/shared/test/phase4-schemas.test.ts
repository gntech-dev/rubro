import { describe, expect, it } from 'vitest';
import {
  christmasBonusCalcSchema,
  createEmployeeSchema,
  createPayrollNoveltySchema,
  profitSharingCalcSchema,
  runPayrollSchema,
  severanceCalcSchema,
  vacationCalcSchema,
} from '../src/index.js';

describe('@rubro/shared Phase 4 payroll schemas', () => {
  it('validates employee, novelty, and payroll run payloads', () => {
    expect(
      createEmployeeSchema.parse({
        companyId: 'cmp-1',
        firstName: 'Ana',
        lastName: 'Pérez',
        cedula: '00113918205',
        position: 'Contadora',
        hireDate: '2024-01-15',
        monthlySalaryDop: '50000.00',
      }).payFrequency,
    ).toBe('MONTHLY');

    expect(
      createPayrollNoveltySchema.parse({
        companyId: 'cmp-1',
        employeeId: 'emp-1',
        periodLabel: '2026-06',
        noveltyType: 'OVERTIME',
        amount: '3500.00',
      }).noveltyType,
    ).toBe('OVERTIME');

    expect(
      runPayrollSchema.parse({
        companyId: 'cmp-1',
        periodLabel: '2026-06',
        periodStart: '2026-06-01',
        periodEnd: '2026-06-30',
        payDate: '2026-06-30',
      }).frequency,
    ).toBe('MONTHLY');
  });

  it('validates Law 16-92 calculator payloads', () => {
    expect(
      christmasBonusCalcSchema.parse({ totalOrdinaryEarningsInYear: '600000.00' })
        .totalOrdinaryEarningsInYear,
    ).toBe('600000.00');
    expect(
      vacationCalcSchema.parse({ monthlySalaryDop: '50000.00', yearsOfService: 5 }).yearsOfService,
    ).toBe(5);
    expect(
      profitSharingCalcSchema.parse({ monthlySalaryDop: '50000.00', yearsOfService: 3 })
        .yearsOfService,
    ).toBe(3);
    expect(
      severanceCalcSchema.parse({
        monthlySalaryDop: '50000.00',
        yearsOfService: 2,
        monthsRemainder: 6,
      }).includeSeverance,
    ).toBe(true);
  });
});
