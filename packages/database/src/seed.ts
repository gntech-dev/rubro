import {
  DO_ISR_SCALES,
  DO_ITBIS_RATES,
  DO_TSS_RATES,
  DO_TSS_SMN_HISTORY,
} from '@rubro/locale-do';
import type { RubroDatabase } from './client.js';
import { payrollParameters, taxParameters } from './schema/parameters.js';

export interface SeedTaxParameterRow {
  countryCode: 'DO';
  parameterKey: string;
  taxCategory: string;
  ratePercent: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  legalReference: string;
  metadata: Record<string, unknown>;
}

export interface SeedPayrollParameterRow {
  countryCode: 'DO';
  parameterKey: string;
  numericValue: string;
  unit: 'PERCENT' | 'DOP' | 'SMN_MULTIPLIER';
  effectiveFrom: string;
  effectiveTo: string | null;
  legalReference: string;
  metadata: Record<string, unknown>;
}

/**
 * Genera la lista determinística de parámetros fiscales y laborales de República Dominicana
 * a partir de las definiciones oficiales en @rubro/locale-do.
 */
export function buildInitialDoSeedParameters(): {
  taxRows: SeedTaxParameterRow[];
  payrollRows: SeedPayrollParameterRow[];
} {
  const taxRows: SeedTaxParameterRow[] = [];
  const payrollRows: SeedPayrollParameterRow[] = [];

  for (const itbis of DO_ITBIS_RATES) {
    taxRows.push(
      {
        countryCode: 'DO',
        parameterKey: 'ITBIS_STANDARD',
        taxCategory: 'STANDARD',
        ratePercent: Number(itbis.standardPercent).toFixed(4),
        effectiveFrom: itbis.effectiveFrom,
        effectiveTo: itbis.effectiveTo,
        legalReference: 'Ley 11-92 Código Tributario Art. 341',
        metadata: { label: 'ITBIS General 18%' },
      },
      {
        countryCode: 'DO',
        parameterKey: 'ITBIS_REDUCED',
        taxCategory: 'REDUCED',
        ratePercent: Number(itbis.reducedPercent).toFixed(4),
        effectiveFrom: itbis.effectiveFrom,
        effectiveTo: itbis.effectiveTo,
        legalReference: 'Ley 11-92 Código Tributario Art. 343',
        metadata: { label: 'ITBIS Reducido 16%' },
      },
      {
        countryCode: 'DO',
        parameterKey: 'ITBIS_ZERO',
        taxCategory: 'ZERO',
        ratePercent: Number(itbis.zeroPercent).toFixed(4),
        effectiveFrom: itbis.effectiveFrom,
        effectiveTo: itbis.effectiveTo,
        legalReference: 'Ley 11-92 Código Tributario Art. 342 (Exportaciones)',
        metadata: { label: 'Tasa Cero Exportaciones 0%' },
      },
    );
  }

  for (const scale of DO_ISR_SCALES) {
    scale.brackets.forEach((bracket, index) => {
      taxRows.push({
        countryCode: 'DO',
        parameterKey: `ISR_BRACKET_${index + 1}`,
        taxCategory: 'ISR_SALARY',
        ratePercent: Number(bracket.ratePercent).toFixed(4),
        effectiveFrom: scale.effectiveFrom,
        effectiveTo: scale.effectiveTo,
        legalReference: 'Ley 11-92 Art. 296 / Resolución DGII 2026',
        metadata: {
          minAnnualDop: bracket.minAnnualDop,
          maxAnnualDop: bracket.maxAnnualDop,
          baseTaxDop: bracket.baseTaxDop,
          excessOverDop: bracket.excessOverDop,
        },
      });
    });
  }

  for (const smn of DO_TSS_SMN_HISTORY) {
    payrollRows.push({
      countryCode: 'DO',
      parameterKey: 'TSS_SMN_MONTHLY',
      numericValue: Number(smn.monthlySmnDop).toFixed(4),
      unit: 'DOP',
      effectiveFrom: smn.effectiveFrom,
      effectiveTo: smn.effectiveTo,
      legalReference: smn.resolution,
      metadata: { resolution: smn.resolution },
    });
  }

  for (const rates of DO_TSS_RATES) {
    const entries: Array<[string, string, 'PERCENT' | 'SMN_MULTIPLIER', string]> = [
      ['TSS_EMPLOYEE_AFP', rates.employeeAfpPercent, 'PERCENT', 'Ley 87-01 (AFP Empleado)'],
      ['TSS_EMPLOYEE_SFS', rates.employeeSfsPercent, 'PERCENT', 'Ley 87-01 (SFS Empleado)'],
      ['TSS_EMPLOYER_AFP', rates.employerAfpPercent, 'PERCENT', 'Ley 87-01 (AFP Empleador)'],
      ['TSS_EMPLOYER_SFS', rates.employerSfsPercent, 'PERCENT', 'Ley 87-01 (SFS Empleador)'],
      ['TSS_EMPLOYER_SRL_DEFAULT', rates.employerSrlDefaultPercent, 'PERCENT', 'Ley 87-01 (SRL Base)'],
      ['INFOTEP_EMPLOYER', rates.employerInfotepPercent, 'PERCENT', 'Ley 116-80 (INFOTEP 1%)'],
      ['TSS_CAP_SRL_SMN', String(rates.srlCapSmnMultiplier), 'SMN_MULTIPLIER', 'Ley 87-01 Tope SRL 4 SMN'],
      ['TSS_CAP_SFS_SMN', String(rates.sfsCapSmnMultiplier), 'SMN_MULTIPLIER', 'Ley 87-01 Tope SFS 10 SMN'],
      ['TSS_CAP_AFP_SMN', String(rates.afpCapSmnMultiplier), 'SMN_MULTIPLIER', 'Ley 87-01 Tope AFP 20 SMN'],
    ];

    for (const [parameterKey, rawVal, unit, legalReference] of entries) {
      payrollRows.push({
        countryCode: 'DO',
        parameterKey,
        numericValue: Number(rawVal).toFixed(4),
        unit,
        effectiveFrom: rates.effectiveFrom,
        effectiveTo: rates.effectiveTo,
        legalReference,
        metadata: {},
      });
    }
  }

  return { taxRows, payrollRows };
}

/**
 * Inserta de manera idempotente los parámetros fiscales y laborales iniciales de RD.
 */
export async function seedDominicanParameters(db: RubroDatabase): Promise<void> {
  const { taxRows, payrollRows } = buildInitialDoSeedParameters();

  if (taxRows.length > 0) {
    await db
      .insert(taxParameters)
      .values(taxRows)
      .onConflictDoNothing({
        target: [taxParameters.countryCode, taxParameters.parameterKey, taxParameters.effectiveFrom],
      });
  }

  if (payrollRows.length > 0) {
    await db
      .insert(payrollParameters)
      .values(payrollRows)
      .onConflictDoNothing({
        target: [
          payrollParameters.countryCode,
          payrollParameters.parameterKey,
          payrollParameters.effectiveFrom,
        ],
      });
  }
}
