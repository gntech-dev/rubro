import { Injectable } from '@nestjs/common';

export type EmployeeStatus = 'ACTIVE' | 'ON_LEAVE' | 'TERMINATED';
export type PayrollFrequency = 'BIWEEKLY' | 'MONTHLY';
export type PayrollNoveltyType =
  | 'BONUS'
  | 'OVERTIME'
  | 'COMMISSION'
  | 'LOAN_DEDUCTION'
  | 'ABSENCE'
  | 'VACATION'
  | 'OTHER_EARNING'
  | 'OTHER_DEDUCTION';

export interface EmployeeRecord {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  cedula: string;
  nss?: string;
  email?: string;
  phone?: string;
  position: string;
  department: string;
  hireDate: string;
  terminationDate?: string;
  status: EmployeeStatus;
  monthlySalaryDop: string;
  payFrequency: PayrollFrequency;
  afpProvider?: string;
  arsProvider?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountType: 'SAVINGS' | 'CHECKING';
  dependentsCount: number;
  riskRatePercent: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollNoveltyRecord {
  id: string;
  companyId: string;
  employeeId: string;
  periodLabel: string;
  noveltyType: PayrollNoveltyType;
  amount: string;
  description?: string;
  appliedInRun: boolean;
  createdAt: string;
}

export interface PayrollRunLineRecord {
  employeeId: string;
  employeeName: string;
  cedula: string;
  nss?: string;
  position: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountType: 'SAVINGS' | 'CHECKING';
  baseSalaryDop: string;
  extraEarningsDop: string;
  grossTotalDop: string;
  employeeAfpDop: string;
  employeeSfsDop: string;
  isrWithheldDop: string;
  otherDeductionsDop: string;
  employerAfpDop: string;
  employerSfsDop: string;
  employerSrlDop: string;
  employerInfotepDop: string;
  netPayDop: string;
  totalEmployerCostDop: string;
}

export interface PayrollRunRecord {
  id: string;
  companyId: string;
  runNumber: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  frequency: PayrollFrequency;
  status: 'DRAFT' | 'APPROVED' | 'PAID' | 'VOIDED';
  employeeCount: number;
  grossTotalDop: string;
  employeeTssTotalDop: string;
  employerTssTotalDop: string;
  isrTotalDop: string;
  otherDeductionsTotalDop: string;
  netTotalDop: string;
  totalEmployerCostDop: string;
  lines: PayrollRunLineRecord[];
  createdAt: string;
}

export interface EmployeeLaborEventRecord {
  id: string;
  companyId: string;
  employeeId: string;
  cedula: string;
  fullName: string;
  eventType: 'HIRE' | 'SALARY_CHANGE' | 'TERMINATION';
  effectiveDate: string;
  previousSalaryDop?: string;
  newSalaryDop?: string;
  notes?: string;
  createdAt: string;
}

@Injectable()
export class Phase4StoreService {
  readonly employees = new Map<string, EmployeeRecord>();
  readonly novelties = new Map<string, PayrollNoveltyRecord>();
  readonly payrollRuns = new Map<string, PayrollRunRecord>();
  readonly laborEvents: EmployeeLaborEventRecord[] = [];

  private runSeq = 0;

  nextRunNumber(): string {
    this.runSeq += 1;
    return `NOM-${String(this.runSeq).padStart(6, '0')}`;
  }

  clear(): void {
    this.employees.clear();
    this.novelties.clear();
    this.payrollRuns.clear();
    this.laborEvents.length = 0;
    this.runSeq = 0;
  }
}
