import { Money } from '@rubro/core-domain';
import type {
  PayrollCalculationResult,
  PayrollComplianceEngine,
  PayrollEmployeeInput,
  SeveranceCalculationInput,
  SeveranceCalculationResult,
} from '@rubro/fiscal-engine';
import Decimal from 'decimal.js';
import {
  DO_ISR_SCALES,
  DO_TSS_RATES,
  DO_TSS_SMN_HISTORY,
  resolveEffectiveRecord,
} from './parameters.js';

const PayrollDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export const DO_MONTHLY_DAILY_DIVISOR = '23.83';
export const DO_BIWEEKLY_DAILY_DIVISOR = '11.91';
export const DO_WEEKLY_DAILY_DIVISOR = '5.5';

export function getPreavisoDays(yearsOfService: number, monthsRemainder: number): number {
  const totalMonths = yearsOfService * 12 + monthsRemainder;
  if (totalMonths < 3) {
    return 0;
  }
  if (totalMonths < 6) {
    return 7;
  }
  if (totalMonths < 12) {
    return 14;
  }
  return 28;
}

export function getCesantiaDays(yearsOfService: number, monthsRemainder: number): number {
  if (yearsOfService < 0 || monthsRemainder < 0 || monthsRemainder >= 12) {
    throw new Error('Antigüedad inválida: años >= 0 y meses restantes entre 0 y 11.');
  }

  if (yearsOfService === 0) {
    if (monthsRemainder < 3) {
      return 0;
    }
    if (monthsRemainder < 6) {
      return 6;
    }
    return 13;
  }

  const daysPerYear = yearsOfService >= 5 ? 23 : 21;
  let fractionDays = 0;
  if (monthsRemainder >= 3 && monthsRemainder < 6) {
    fractionDays = 6;
  } else if (monthsRemainder >= 6) {
    fractionDays = 13;
  }

  return yearsOfService * daysPerYear + fractionDays;
}

export function getStatutoryVacationDays(yearsOfService: number): number {
  if (yearsOfService < 1) {
    return 0;
  }
  return yearsOfService >= 5 ? 18 : 14;
}

export function calculateAnnualIsrFromNetTaxableDop(
  annualNetTaxableDop: Decimal.Value,
  asOfDate: Date = new Date(),
): Money {
  const annual = new PayrollDecimal(annualNetTaxableDop);
  if (annual.lessThanOrEqualTo(0)) {
    return Money.zero('DOP');
  }

  const scale = resolveEffectiveRecord(DO_ISR_SCALES, asOfDate);
  const bracket = scale.brackets.find((b) => {
    const min = new PayrollDecimal(b.minAnnualDop);
    const max = b.maxAnnualDop === null ? null : new PayrollDecimal(b.maxAnnualDop);
    return annual.greaterThanOrEqualTo(min) && (max === null || annual.lessThanOrEqualTo(max));
  });

  if (!bracket) {
    throw new Error('No se encontró tramo aplicable en la escala de ISR.');
  }

  const rate = new PayrollDecimal(bracket.ratePercent);
  if (rate.isZero()) {
    return Money.zero('DOP');
  }

  const excess = Decimal.max(0, annual.minus(new PayrollDecimal(bracket.excessOverDop)));
  const tax = new PayrollDecimal(bracket.baseTaxDop).plus(excess.times(rate.dividedBy(100)));
  return Money.from(tax, 'DOP').round(2);
}

export function calculateChristmasBonus(params: {
  totalOrdinaryEarningsInYear: Money;
  asOfDate?: Date;
}): {
  grossAmount: Money;
  taxExemptCap: Money;
  taxableExcess: Money;
} {
  const smnRecord = resolveEffectiveRecord(DO_TSS_SMN_HISTORY, params.asOfDate);
  const tssRates = resolveEffectiveRecord(DO_TSS_RATES, params.asOfDate);
  const currency = params.totalOrdinaryEarningsInYear.currency;

  const grossAmount = params.totalOrdinaryEarningsInYear.divide(12).round(2);
  const taxExemptCap = Money.from(smnRecord.monthlySmnDop, currency)
    .multiply(tssRates.christmasBonusExemptSmnMultiplier)
    .round(2);

  const taxableExcess = grossAmount.greaterThan(taxExemptCap)
    ? grossAmount.subtract(taxExemptCap).round(2)
    : Money.zero(currency);

  return {
    grossAmount,
    taxExemptCap,
    taxableExcess,
  };
}

export class DominicanPayrollEngine implements PayrollComplianceEngine {
  readonly countryCode = 'DO' as const;

  calculatePayroll(input: PayrollEmployeeInput): PayrollCalculationResult {
    const asOfDate = input.asOfDate ?? new Date();
    const smnRecord = resolveEffectiveRecord(DO_TSS_SMN_HISTORY, asOfDate);
    const rates = resolveEffectiveRecord(DO_TSS_RATES, asOfDate);

    const currency = input.grossSalary.currency;
    const otherEarnings = input.otherTaxableEarnings ?? Money.zero(currency);
    const grossTotal = input.grossSalary.add(otherEarnings).round(2);

    const periodMultiplier = input.frequency === 'BIWEEKLY' ? 2 : 1;
    const monthlyEquivalentSalary = input.grossSalary.multiply(periodMultiplier);
    const monthlyEquivalentGross = grossTotal.multiply(periodMultiplier);

    const riskRate = new PayrollDecimal(input.riskRatePercent ?? rates.employerSrlDefaultPercent);
    const minRisk = new PayrollDecimal(rates.employerSrlMinPercent);
    const maxRisk = new PayrollDecimal(rates.employerSrlMaxPercent);
    if (riskRate.lessThan(minRisk) || riskRate.greaterThan(maxRisk)) {
      throw new Error(
        `La tasa SRL debe estar entre ${rates.employerSrlMinPercent}% y ${rates.employerSrlMaxPercent}%.`,
      );
    }

    const monthlySmn = Money.from(smnRecord.monthlySmnDop, currency);
    const afpCap = monthlySmn.multiply(rates.afpCapSmnMultiplier);
    const sfsCap = monthlySmn.multiply(rates.sfsCapSmnMultiplier);
    const srlCap = monthlySmn.multiply(rates.srlCapSmnMultiplier);

    const afpBaseMonthly = Money.min(monthlyEquivalentSalary, afpCap);
    const sfsBaseMonthly = Money.min(monthlyEquivalentSalary, sfsCap);
    const srlBaseMonthly = Money.min(monthlyEquivalentSalary, srlCap);

    const employeePension = afpBaseMonthly
      .percentage(rates.employeeAfpPercent)
      .divide(periodMultiplier)
      .round(2);
    const employeeHealth = sfsBaseMonthly
      .percentage(rates.employeeSfsPercent)
      .divide(periodMultiplier)
      .round(2);
    const employeeTssTotal = employeePension.add(employeeHealth).round(2);

    const employerPension = afpBaseMonthly
      .percentage(rates.employerAfpPercent)
      .divide(periodMultiplier)
      .round(2);
    const employerHealth = sfsBaseMonthly
      .percentage(rates.employerSfsPercent)
      .divide(periodMultiplier)
      .round(2);
    const employerSrl = srlBaseMonthly
      .percentage(riskRate)
      .divide(periodMultiplier)
      .round(2);
    const employerInfotep = grossTotal.percentage(rates.employerInfotepPercent).round(2);
    const employerTssTotal = employerPension
      .add(employerHealth)
      .add(employerSrl)
      .add(employerInfotep)
      .round(2);

    // El ISR salarial se calcula sobre el ingreso gravable luego de deducir AFP y SFS del empleado
    const monthlyEmployeeTss = employeeTssTotal.multiply(periodMultiplier);
    const monthlyNetTaxable = monthlyEquivalentGross.subtract(monthlyEmployeeTss).round(2);
    const annualNetTaxable = monthlyNetTaxable.multiply(12);
    const annualIsr = calculateAnnualIsrFromNetTaxableDop(annualNetTaxable.amount, asOfDate);
    const incomeTaxWithheld = annualIsr
      .divide(12 * periodMultiplier)
      .round(2);

    const netPay = grossTotal.subtract(employeeTssTotal).subtract(incomeTaxWithheld).round(2);
    const totalEmployerCost = grossTotal.add(employerTssTotal).round(2);

    return {
      employeeId: input.employeeId,
      grossTotal,
      employeeSocialSecurity: {
        pension: employeePension,
        health: employeeHealth,
        total: employeeTssTotal,
      },
      employerSocialSecurity: {
        pension: employerPension,
        health: employerHealth,
        occupationalRisk: employerSrl,
        trainingContribution: employerInfotep,
        total: employerTssTotal,
      },
      incomeTaxBase: monthlyNetTaxable.divide(periodMultiplier).round(2),
      incomeTaxWithheld,
      netPay,
      totalEmployerCost,
    };
  }

  calculateTermination(input: SeveranceCalculationInput): SeveranceCalculationResult {
    const currency = input.monthlySalary.currency;
    const dailySalary = input.monthlySalary.divide(DO_MONTHLY_DAILY_DIVISOR).round(2);

    const noticeDays = input.includeNotice === false
      ? 0
      : getPreavisoDays(input.yearsOfService, input.monthsRemainder);
    const severanceDays = input.includeSeverance === false
      ? 0
      : getCesantiaDays(input.yearsOfService, input.monthsRemainder);

    const vacationDays = input.unusedVacationDays ?? 0;
    const monthsForChristmas = input.monthsWorkedInCurrentYearForChristmas ?? 0;

    const noticeAmount = dailySalary.multiply(noticeDays).round(2);
    const severanceAmount = dailySalary.multiply(severanceDays).round(2);
    const vacationAmount = dailySalary.multiply(vacationDays).round(2);
    const christmasBonusAmount = input.monthlySalary
      .multiply(monthsForChristmas)
      .divide(12)
      .round(2);

    const totalPayable = noticeAmount
      .add(severanceAmount)
      .add(vacationAmount)
      .add(christmasBonusAmount)
      .round(2);

    return {
      dailySalary: dailySalary.currency === currency ? dailySalary : Money.zero(currency),
      noticeDays,
      noticeAmount,
      severanceDays,
      severanceAmount,
      vacationDays,
      vacationAmount,
      christmasBonusAmount,
      totalPayable,
    };
  }
}

export function calculateVacationPay(params: {
  monthlySalary: Money;
  yearsOfService: number;
}): {
  statutoryDays: number;
  dailySalary: Money;
  vacationPay: Money;
} {
  const statutoryDays = getStatutoryVacationDays(params.yearsOfService);
  const dailySalary = params.monthlySalary.divide(DO_MONTHLY_DAILY_DIVISOR).round(2);
  const vacationPay = dailySalary.multiply(statutoryDays).round(2);

  return {
    statutoryDays,
    dailySalary,
    vacationPay,
  };
}

/**
 * Calcula la Participación en Beneficios / Bonificación anual (Art. 223 Código de Trabajo):
 * tope legal de 45 días (< 3 años) o 60 días (>= 3 años), y retención de 0.50% INFOTEP
 * al trabajador sobre bonificaciones extraordinarias (Ley 116-80).
 */
export function calculateProfitSharingBonus(params: {
  monthlySalary: Money;
  yearsOfService: number;
  companyNetProfitPool?: Money;
  totalEligiblePayrollWeight?: number;
  asOfDate?: Date;
}): {
  maxDays: number;
  grossBonus: Money;
  infotepEmployeeWithholding: Money;
  netBonus: Money;
} {
  const maxDays = params.yearsOfService >= 3 ? 60 : 45;
  const dailySalary = params.monthlySalary.divide(DO_MONTHLY_DAILY_DIVISOR).round(2);
  const legalCap = dailySalary.multiply(maxDays).round(2);

  let grossBonus = legalCap;
  if (
    params.companyNetProfitPool &&
    params.totalEligiblePayrollWeight !== undefined &&
    params.totalEligiblePayrollWeight > 0
  ) {
    const share = params.companyNetProfitPool
      .multiply(params.monthlySalary.amount)
      .divide(params.totalEligiblePayrollWeight)
      .round(2);
    grossBonus = Money.min(legalCap, share);
  }

  const infotepEmployeeWithholding = grossBonus.percentage('0.50').round(2);
  const netBonus = grossBonus.subtract(infotepEmployeeWithholding).round(2);

  return {
    maxDays,
    grossBonus,
    infotepEmployeeWithholding,
    netBonus,
  };
}
