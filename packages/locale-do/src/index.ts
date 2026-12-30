export * from './parameters.js';
export * from './tax-id.js';
export * from './fiscal-sequence.js';
export * from './tax-calculator.js';
export * from './payroll.js';
export * from './ecf-xml.js';
export * from './dgii-client.js';
export * from './dgii-reports.js';
export * from './dgii-rnc-registry.js';
export * from './payroll-exports.js';

export type PosFiscalKind = 'CONSUMPTION' | 'CREDIT' | 'SPECIAL' | 'GOVERNMENT';

// DGII Reglamento 254-06 Art. 2, NG 06-2018 and NG 05-2019: default voucher kind by customer classification.
export function defaultFiscalKindForClassification(classification?: string | null): PosFiscalKind {
  switch (classification) {
    case 'CREDITO_FISCAL':
      return 'CREDIT';
    case 'REGIMEN_ESPECIAL':
      return 'SPECIAL';
    case 'GUBERNAMENTAL':
      return 'GOVERNMENT';
    case 'FINAL_CONSUMER':
    default:
      return 'CONSUMPTION';
  }
}

// DGII NG 06-2018 and NG 05-2019, document series for domestic POS sales.
export function posDocumentType(kind: PosFiscalKind, electronic: boolean) {
  const types = {
    CONSUMPTION: ['B02', 'E32'], CREDIT: ['B01', 'E31'],
    SPECIAL: ['B14', 'E44'], GOVERNMENT: ['B15', 'E45'],
  } as const;
  return types[kind][electronic ? 1 : 0];
}
