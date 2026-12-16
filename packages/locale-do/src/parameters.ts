export interface EffectiveDatedRecord {
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo: string | null; // YYYY-MM-DD | null
}

export interface DoSmnRecord extends EffectiveDatedRecord {
  monthlySmnDop: string;
  resolution: string;
}

export interface DoTssRatesRecord extends EffectiveDatedRecord {
  employeeAfpPercent: string;
  employeeSfsPercent: string;
  employerAfpPercent: string;
  employerSfsPercent: string;
  employerSrlDefaultPercent: string;
  employerSrlMinPercent: string;
  employerSrlMaxPercent: string;
  employerInfotepPercent: string;
  employeeBonusInfotepPercent: string;
  srlCapSmnMultiplier: number;
  sfsCapSmnMultiplier: number;
  afpCapSmnMultiplier: number;
  christmasBonusExemptSmnMultiplier: number;
}

export interface DoIsrBracket {
  minAnnualDop: string;
  maxAnnualDop: string | null;
  ratePercent: string;
  baseTaxDop: string;
  excessOverDop: string;
}

export interface DoIsrScaleRecord extends EffectiveDatedRecord {
  brackets: readonly DoIsrBracket[];
}

export interface DoItbisRateRecord extends EffectiveDatedRecord {
  standardPercent: string;
  reducedPercent: string;
  zeroPercent: string;
  exemptPercent: string;
}

export const DO_TIMEZONE = 'America/Santo_Domingo';

export const DO_TSS_SMN_HISTORY: readonly DoSmnRecord[] = [
  {
    effectiveFrom: '2025-04-01',
    effectiveTo: '2026-01-31',
    monthlySmnDop: '21674.80',
    resolution: 'Resolución TSS 01-2025 (Fase 1)',
  },
  {
    effectiveFrom: '2026-02-01',
    effectiveTo: null,
    monthlySmnDop: '23223.00',
    resolution: 'Resolución TSS 01-2025 (Fase 2)',
  },
] as const;

export const DO_TSS_RATES: readonly DoTssRatesRecord[] = [
  {
    effectiveFrom: '2025-04-01',
    effectiveTo: null,
    employeeAfpPercent: '2.87',
    employeeSfsPercent: '3.04',
    employerAfpPercent: '7.10',
    employerSfsPercent: '7.09',
    employerSrlDefaultPercent: '1.10',
    employerSrlMinPercent: '1.10',
    employerSrlMaxPercent: '1.30',
    employerInfotepPercent: '1.00',
    employeeBonusInfotepPercent: '0.50',
    srlCapSmnMultiplier: 4,
    sfsCapSmnMultiplier: 10,
    afpCapSmnMultiplier: 20,
    christmasBonusExemptSmnMultiplier: 5,
  },
] as const;

export const DO_ISR_SCALES: readonly DoIsrScaleRecord[] = [
  {
    effectiveFrom: '2025-01-01',
    effectiveTo: null,
    brackets: [
      {
        minAnnualDop: '0.00',
        maxAnnualDop: '416220.01',
        ratePercent: '0',
        baseTaxDop: '0.00',
        excessOverDop: '0.00',
      },
      {
        minAnnualDop: '416220.01',
        maxAnnualDop: '624329.01',
        ratePercent: '15',
        baseTaxDop: '0.00',
        excessOverDop: '416220.01',
      },
      {
        minAnnualDop: '624329.01',
        maxAnnualDop: '867123.00',
        ratePercent: '20',
        baseTaxDop: '31216.00',
        excessOverDop: '624329.01',
      },
      {
        minAnnualDop: '867123.00',
        maxAnnualDop: null,
        ratePercent: '25',
        baseTaxDop: '79776.00',
        excessOverDop: '867123.01',
      },
    ],
  },
] as const;

export const DO_ITBIS_RATES: readonly DoItbisRateRecord[] = [
  {
    effectiveFrom: '2016-01-01',
    effectiveTo: null,
    standardPercent: '18',
    reducedPercent: '16',
    zeroPercent: '0',
    exemptPercent: '0',
  },
] as const;

export const DO_ECF_TYPES = {
  '31': 'Factura de Crédito Fiscal Electrónica',
  '32': 'Factura de Consumo Electrónica',
  '33': 'Nota de Débito Electrónica',
  '34': 'Nota de Crédito Electrónica',
  '41': 'Comprobante Electrónico de Compras',
  '43': 'Comprobante Electrónico para Gastos Menores',
  '44': 'Comprobante Electrónico para Regímenes Especiales',
  '45': 'Comprobante Electrónico Gubernamental',
  '46': 'Comprobante Electrónico para Exportaciones',
  '47': 'Comprobante Electrónico para Pagos al Exterior',
} as const;

export const DO_NCF_TYPES = {
  '01': 'Factura de Crédito Fiscal',
  '02': 'Factura de Consumo',
  '03': 'Nota de Débito',
  '04': 'Nota de Crédito',
  '11': 'Comprobante de Compras',
  '12': 'Registro Único de Ingresos',
  '13': 'Comprobante para Gastos Menores',
  '14': 'Comprobante para Regímenes Especiales',
  '15': 'Comprobante Gubernamental',
  '16': 'Comprobante para Exportaciones',
  '17': 'Comprobante para Pagos al Exterior',
} as const;

export const DO_RETENTION_RATES = {
  itbis: {
    none: '0',
    professionalServicesLegalEntity: '30',
    informalSupplierGoods: '75',
    individualServicesOrRent: '100',
  },
  isr: {
    none: '0',
    technicalServicesOrConstruction: '2',
    professionalFees: '10',
    medicalFees: '15',
    foreignPayments: '27',
  },
} as const;

export function toSantoDomingoDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function resolveEffectiveRecord<T extends EffectiveDatedRecord>(
  records: readonly T[],
  asOfDate: Date = new Date(),
): T {
  const isoDate = toSantoDomingoDateString(asOfDate);
  const matched = records.find(
    (record) =>
      isoDate >= record.effectiveFrom &&
      (record.effectiveTo === null || isoDate <= record.effectiveTo),
  );

  if (!matched) {
    throw new Error(`No existe parámetro normativo vigente para la fecha ${isoDate}.`);
  }

  return matched;
}
