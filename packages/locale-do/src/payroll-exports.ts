import Decimal from 'decimal.js';
import { normalizeDominicanId } from './tax-id.js';

const ExportDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

function fmt2(value: Decimal.Value): string {
  return new ExportDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export interface SuirPlusEntry {
  cedula: string;
  nss?: string;
  noveltyCode?: '01' | '02' | '03' | '04'; // 01=Normal, 02=Ingreso, 03=Salida, 04=Cambio salario
  contributableSalaryDop: Decimal.Value;
  employeeAfpDop: Decimal.Value;
  employeeSfsDop: Decimal.Value;
  employerAfpDop: Decimal.Value;
  employerSfsDop: Decimal.Value;
  employerSrlDop: Decimal.Value;
  employerInfotepDop: Decimal.Value;
  isrWithheldDop: Decimal.Value;
}

export interface SuirPlusExportResult {
  format: 'SUIR_PLUS';
  fileType: 'AM' | 'NM';
  period: string;
  recordCount: number;
  headerLine: string;
  detailLines: string[];
  summaryLine: string;
  txtContent: string;
  totals: {
    contributableSalaryDop: string;
    totalTssDop: string;
    totalIsrDop: string;
  };
}

/**
 * Genera archivo de autodeterminación (AM) o novedades (NM) compatible con SUIR+ (TSS).
 */
export function generateSuirPlusTssFile(input: {
  companyTaxId: string;
  periodYYYYMM: string;
  fileType: 'AM' | 'NM';
  entries: SuirPlusEntry[];
}): SuirPlusExportResult {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  let totalSalary = new ExportDecimal(0);
  let totalTss = new ExportDecimal(0);
  let totalIsr = new ExportDecimal(0);

  const detailLines = input.entries.map((e) => {
    const cedula = normalizeDominicanId(e.cedula);
    const salary = new ExportDecimal(e.contributableSalaryDop);
    const afpEmp = new ExportDecimal(e.employeeAfpDop);
    const sfsEmp = new ExportDecimal(e.employeeSfsDop);
    const afpPat = new ExportDecimal(e.employerAfpDop);
    const sfsPat = new ExportDecimal(e.employerSfsDop);
    const srlPat = new ExportDecimal(e.employerSrlDop);
    const infotep = new ExportDecimal(e.employerInfotepDop);
    const isr = new ExportDecimal(e.isrWithheldDop);

    totalSalary = totalSalary.plus(salary);
    totalTss = totalTss.plus(afpEmp).plus(sfsEmp).plus(afpPat).plus(sfsPat).plus(srlPat).plus(infotep);
    totalIsr = totalIsr.plus(isr);

    return [
      'D',
      cedula,
      (e.nss ?? '').trim(),
      e.noveltyCode ?? '01',
      fmt2(salary),
      fmt2(afpEmp),
      fmt2(sfsEmp),
      fmt2(afpPat),
      fmt2(sfsPat),
      fmt2(srlPat),
      fmt2(infotep),
      fmt2(isr),
    ].join('|');
  });

  const headerLine = `E|${input.fileType}|${companyRnc}|${input.periodYYYYMM}`;
  const summaryLine = `S|${detailLines.length}|${fmt2(totalSalary)}|${fmt2(totalTss)}|${fmt2(totalIsr)}`;

  return {
    format: 'SUIR_PLUS',
    fileType: input.fileType,
    period: input.periodYYYYMM,
    recordCount: detailLines.length,
    headerLine,
    detailLines,
    summaryLine,
    txtContent: [headerLine, ...detailLines, summaryLine].join('\n'),
    totals: {
      contributableSalaryDop: fmt2(totalSalary),
      totalTssDop: fmt2(totalTss),
      totalIsrDop: fmt2(totalIsr),
    },
  };
}

export interface AchPayrollEntry {
  bankName: string;
  accountNumber: string;
  accountType: 'SAVINGS' | 'CHECKING';
  cedula: string;
  employeeName: string;
  amountDop: Decimal.Value;
  concept: string;
}

export interface AchDisbursementResult {
  format: 'ACH_CSV';
  batchReference: string;
  executionDate: string;
  recordCount: number;
  totalAmountDop: string;
  csvContent: string;
}

/**
 * Genera archivo CSV de dispersión bancaria ACH para pago de nómina en RD.
 */
export function generateAchPayrollDisbursement(input: {
  companyTaxId: string;
  companyName: string;
  executionDate: string;
  batchReference: string;
  entries: AchPayrollEntry[];
}): AchDisbursementResult {
  let total = new ExportDecimal(0);
  const header = 'BANCO,CUENTA,TIPO_CUENTA,CEDULA,NOMBRE,MONTO,MONEDA,CONCEPTO';
  const rows = input.entries.map((entry) => {
    const amount = new ExportDecimal(entry.amountDop);
    total = total.plus(amount);
    return [
      escapeCsvCell(entry.bankName),
      escapeCsvCell(entry.accountNumber),
      entry.accountType === 'CHECKING' ? 'CC' : 'CA',
      normalizeDominicanId(entry.cedula),
      escapeCsvCell(entry.employeeName),
      fmt2(amount),
      'DOP',
      escapeCsvCell(entry.concept),
    ].join(',');
  });

  return {
    format: 'ACH_CSV',
    batchReference: input.batchReference,
    executionDate: input.executionDate,
    recordCount: rows.length,
    totalAmountDop: fmt2(total),
    csvContent: [header, ...rows].join('\n'),
  };
}

export interface Dgt3EmployeeEntry {
  cedula: string;
  fullName: string;
  position: string;
  department?: string;
  hireDate: string;
  monthlySalaryDop: Decimal.Value;
  status: string;
}

export function generateDgt3Report(input: {
  companyTaxId: string;
  companyName: string;
  year: number;
  employees: Dgt3EmployeeEntry[];
}) {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  const header = 'RNC_EMPRESA,ANO,CEDULA,NOMBRE_COMPLETO,CARGO,DEPARTAMENTO,FECHA_INGRESO,SALARIO_MENSUAL,ESTADO';
  const rows = input.employees.map((emp) =>
    [
      companyRnc,
      String(input.year),
      normalizeDominicanId(emp.cedula),
      escapeCsvCell(emp.fullName),
      escapeCsvCell(emp.position),
      escapeCsvCell(emp.department ?? 'GENERAL'),
      emp.hireDate.slice(0, 10),
      fmt2(emp.monthlySalaryDop),
      emp.status,
    ].join(','),
  );

  return {
    form: 'DGT-3' as const,
    companyRnc,
    companyName: input.companyName,
    year: input.year,
    recordCount: rows.length,
    csvContent: [header, ...rows].join('\n'),
  };
}

export interface Dgt4ChangeEntry {
  cedula: string;
  fullName: string;
  eventType: 'HIRE' | 'SALARY_CHANGE' | 'TERMINATION';
  effectiveDate: string;
  previousSalaryDop?: Decimal.Value;
  newSalaryDop?: Decimal.Value;
  notes?: string;
}

export function generateDgt4Report(input: {
  companyTaxId: string;
  companyName: string;
  periodYYYYMM: string;
  changes: Dgt4ChangeEntry[];
}) {
  const companyRnc = normalizeDominicanId(input.companyTaxId);
  const eventLabels: Record<Dgt4ChangeEntry['eventType'], string> = {
    HIRE: 'INGRESO',
    SALARY_CHANGE: 'CAMBIO_SALARIO',
    TERMINATION: 'SALIDA',
  };

  const header =
    'RNC_EMPRESA,PERIODO,CEDULA,NOMBRE_COMPLETO,TIPO_NOVEDAD,FECHA_EFECTIVA,SALARIO_ANTERIOR,SALARIO_NUEVO,OBSERVACIONES';
  const rows = input.changes.map((chg) =>
    [
      companyRnc,
      input.periodYYYYMM,
      normalizeDominicanId(chg.cedula),
      escapeCsvCell(chg.fullName),
      eventLabels[chg.eventType],
      chg.effectiveDate.slice(0, 10),
      chg.previousSalaryDop !== undefined ? fmt2(chg.previousSalaryDop) : '',
      chg.newSalaryDop !== undefined ? fmt2(chg.newSalaryDop) : '',
      escapeCsvCell(chg.notes ?? ''),
    ].join(','),
  );

  return {
    form: 'DGT-4' as const,
    companyRnc,
    companyName: input.companyName,
    period: input.periodYYYYMM,
    recordCount: rows.length,
    csvContent: [header, ...rows].join('\n'),
  };
}
