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

// DGII NG 06-2018 and NG 05-2019, document series for domestic POS sales.
export function posDocumentType(kind: 'CONSUMPTION' | 'CREDIT' | 'SPECIAL' | 'GOVERNMENT', electronic: boolean) {
  const types = {
    CONSUMPTION: ['B02', 'E32'], CREDIT: ['B01', 'E31'],
    SPECIAL: ['B14', 'E44'], GOVERNMENT: ['B15', 'E45'],
  } as const;
  return types[kind][electronic ? 1 : 0];
}
