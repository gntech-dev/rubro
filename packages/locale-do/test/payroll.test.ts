import { Money } from '@rubro/core-domain';
import { describe, expect, it } from 'vitest';
import { DO_TSS_SMN_HISTORY, resolveEffectiveRecord } from '../src/parameters.js';
import {
  DominicanPayrollEngine,
  calculateAnnualIsrFromNetTaxableDop,
  calculateChristmasBonus,
  getCesantiaDays,
  getPreavisoDays,
} from '../src/payroll.js';

describe('DominicanPayrollEngine (TSS, ISR, INFOTEP & Ley 16-92)', () => {
  const engine = new DominicanPayrollEngine();

  it('resolves effective SMN by date (2025 vs Feb 2026)', () => {
    const smn2025 = resolveEffectiveRecord(DO_TSS_SMN_HISTORY, new Date('2025-10-15T12:00:00Z'));
    expect(smn2025.monthlySmnDop).toBe('21674.80');

    const smn2026 = resolveEffectiveRecord(DO_TSS_SMN_HISTORY, new Date('2026-03-15T12:00:00Z'));
    expect(smn2026.monthlySmnDop).toBe('23223.00');
  });

  it('computes TSS and zero ISR for salary below exempt annual threshold', () => {
    const result = engine.calculatePayroll({
      employeeId: 'emp-1',
      grossSalary: Money.from('30000.00', 'DOP'),
      frequency: 'MONTHLY',
      asOfDate: new Date('2026-03-15T12:00:00Z'),
    });

    // AFP 2.87% = 861.00, SFS 3.04% = 912.00 => TSS = 1,773.00
    expect(result.employeeSocialSecurity.pension.toFixed(2)).toBe('861.00');
    expect(result.employeeSocialSecurity.health.toFixed(2)).toBe('912.00');
    expect(result.employeeSocialSecurity.total.toFixed(2)).toBe('1773.00');
    expect(result.incomeTaxWithheld.toFixed(2)).toBe('0.00');
    expect(result.netPay.toFixed(2)).toBe('28227.00');

    // Empleador: AFP 7.10% = 2130.00, SFS 7.09% = 2127.00, SRL 1.10% = 330.00, INFOTEP 1% = 300.00
    expect(result.employerSocialSecurity.pension.toFixed(2)).toBe('2130.00');
    expect(result.employerSocialSecurity.health.toFixed(2)).toBe('2127.00');
    expect(result.employerSocialSecurity.occupationalRisk.toFixed(2)).toBe('330.00');
    expect(result.employerSocialSecurity.trainingContribution.toFixed(2)).toBe('300.00');
    expect(result.totalEmployerCost.toFixed(2)).toBe('34887.00');
  });

  it('calculates progressive ISR across all brackets', () => {
    expect(calculateAnnualIsrFromNetTaxableDop('416220.01').toFixed(2)).toBe('0.00');
    // Bracket 15%: 500,000 => (500,000 - 416,220.01) * 0.15 = 12,567.00
    expect(calculateAnnualIsrFromNetTaxableDop('500000.00').toFixed(2)).toBe('12567.00');
    // Bracket 20%: 700,000 => 31,216 + (700,000 - 624,329.01) * 0.20 = 46,350.20
    expect(calculateAnnualIsrFromNetTaxableDop('700000.00').toFixed(2)).toBe('46350.20');
    // Bracket 25%: 1,000,000 => 79,776 + (1,000,000 - 867,123.01) * 0.25 = 112,995.25
    expect(calculateAnnualIsrFromNetTaxableDop('1000000.00').toFixed(2)).toBe('112995.25');
  });

  it('enforces 4 / 10 / 20 SMN contribution caps while keeping INFOTEP uncapped', () => {
    const result = engine.calculatePayroll({
      employeeId: 'emp-exec',
      grossSalary: Money.from('500000.00', 'DOP'),
      frequency: 'MONTHLY',
      asOfDate: new Date('2026-03-15T12:00:00Z'),
    });

    // SMN = 23,223.00
    // AFP cap = 464,460 -> emp 2.87% = 13,330.00
    // SFS cap = 232,230 -> emp 3.04% = 7,059.79
    // SRL cap = 92,892 -> empR 1.10% = 1,021.81
    // INFOTEP uncapped = 500,000 * 1% = 5,000.00
    expect(result.employeeSocialSecurity.pension.toFixed(2)).toBe('13330.00');
    expect(result.employeeSocialSecurity.health.toFixed(2)).toBe('7059.79');
    expect(result.employerSocialSecurity.occupationalRisk.toFixed(2)).toBe('1021.81');
    expect(result.employerSocialSecurity.trainingContribution.toFixed(2)).toBe('5000.00');
    expect(Number(result.incomeTaxWithheld.toFixed(2))).toBeGreaterThan(100000);
  });

  it('calculates biweekly payroll consistently', () => {
    const biweekly = engine.calculatePayroll({
      employeeId: 'emp-bw',
      grossSalary: Money.from('30000.00', 'DOP'),
      frequency: 'BIWEEKLY',
      asOfDate: new Date('2026-03-15T12:00:00Z'),
    });

    // 30k quincenal = 60k mensual equivalente -> paga ISR
    expect(Number(biweekly.incomeTaxWithheld.toFixed(2))).toBeGreaterThan(0);
    expect(biweekly.netPay.lessThan(biweekly.grossTotal)).toBe(true);
  });

  it('calculates Ley 16-92 preaviso, cesantia, and christmas bonus exemption cap', () => {
    expect(getPreavisoDays(0, 2)).toBe(0);
    expect(getPreavisoDays(0, 4)).toBe(7);
    expect(getPreavisoDays(0, 8)).toBe(14);
    expect(getPreavisoDays(2, 0)).toBe(28);

    expect(getCesantiaDays(0, 2)).toBe(0);
    expect(getCesantiaDays(0, 4)).toBe(6);
    expect(getCesantiaDays(0, 8)).toBe(13);
    expect(getCesantiaDays(2, 6)).toBe(55); // 2*21 + 13
    expect(getCesantiaDays(7, 0)).toBe(161); // 7*23

    const term = engine.calculateTermination({
      monthlySalary: Money.from('55000.00', 'DOP'),
      yearsOfService: 7,
      monthsRemainder: 0,
      unusedVacationDays: 18,
      monthsWorkedInCurrentYearForChristmas: 9,
    });

    expect(term.dailySalary.toFixed(2)).toBe('2308.02');
    expect(term.noticeDays).toBe(28);
    expect(term.severanceDays).toBe(161);
    expect(term.christmasBonusAmount.toFixed(2)).toBe('41250.00');

    const bonus = calculateChristmasBonus({
      totalOrdinaryEarningsInYear: Money.from('1800000.00', 'DOP'),
      asOfDate: new Date('2026-12-10T12:00:00Z'),
    });
    expect(bonus.grossAmount.toFixed(2)).toBe('150000.00');
    expect(bonus.taxExemptCap.toFixed(2)).toBe('116115.00'); // 5 * 23,223.00
    expect(bonus.taxableExcess.toFixed(2)).toBe('33885.00');
  });
});
