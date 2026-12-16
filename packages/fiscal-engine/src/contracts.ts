import type { CurrencyCode, Money } from '@rubro/core-domain';
import type Decimal from 'decimal.js';

export type CountryCode = 'DO' | string;

export type TaxIdKind = 'RNC' | 'CEDULA' | 'PASSPORT' | 'FOREIGN_TAX_ID';

export interface TaxIdValidationResult {
  valid: boolean;
  kind?: TaxIdKind;
  normalized?: string;
  formatted?: string;
  reason?: string;
}

export interface TaxIdValidator {
  readonly countryCode: CountryCode;
  validate(rawValue: string): TaxIdValidationResult;
}

export interface FiscalSequenceParseResult {
  valid: boolean;
  series?: string;
  documentTypeCode?: string;
  sequenceNumber?: number;
  normalized?: string;
  isElectronic?: boolean;
  reason?: string;
}

export interface FiscalSequenceValidator {
  readonly countryCode: CountryCode;
  parseAndValidate(rawSequence: string): FiscalSequenceParseResult;
}

export type TaxRateCategory = 'STANDARD' | 'REDUCED' | 'ZERO' | 'EXEMPT';

export interface TaxLineInput {
  quantity: Decimal.Value;
  unitPrice: Money;
  discountRatePercent?: Decimal.Value;
  taxCategory: TaxRateCategory;
  priceIncludesTax?: boolean;
  asOfDate?: Date;
}

export interface TaxLineResult {
  netSubtotal: Money;
  discountAmount: Money;
  taxableBase: Money;
  taxRatePercent: Decimal;
  taxAmount: Money;
  grossTotal: Money;
}

export interface RetentionRuleInput {
  taxableBase: Money;
  taxAmount: Money;
  taxRetentionPercent?: Decimal.Value;
  incomeTaxRetentionPercent?: Decimal.Value;
}

export interface RetentionResult {
  taxRetained: Money;
  incomeTaxRetained: Money;
  totalRetained: Money;
  netPayable: Money;
}

export interface TaxCalculator {
  readonly countryCode: CountryCode;
  calculateLine(input: TaxLineInput): TaxLineResult;
  calculateRetentions(input: RetentionRuleInput): RetentionResult;
}

export type PayrollFrequency = 'MONTHLY' | 'BIWEEKLY';

export interface PayrollEmployeeInput {
  employeeId: string;
  grossSalary: Money;
  otherTaxableEarnings?: Money;
  frequency: PayrollFrequency;
  riskRatePercent?: Decimal.Value;
  asOfDate?: Date;
}

export interface PayrollCalculationResult {
  employeeId: string;
  grossTotal: Money;
  employeeSocialSecurity: {
    pension: Money;
    health: Money;
    total: Money;
  };
  employerSocialSecurity: {
    pension: Money;
    health: Money;
    occupationalRisk: Money;
    trainingContribution: Money;
    total: Money;
  };
  incomeTaxBase: Money;
  incomeTaxWithheld: Money;
  netPay: Money;
  totalEmployerCost: Money;
}

export interface SeveranceCalculationInput {
  monthlySalary: Money;
  yearsOfService: number;
  monthsRemainder: number;
  daysRemainder?: number;
  includeNotice?: boolean;
  includeSeverance?: boolean;
  unusedVacationDays?: number;
  monthsWorkedInCurrentYearForChristmas?: number;
}

export interface SeveranceCalculationResult {
  dailySalary: Money;
  noticeDays: number;
  noticeAmount: Money;
  severanceDays: number;
  severanceAmount: Money;
  vacationDays: number;
  vacationAmount: Money;
  christmasBonusAmount: Money;
  totalPayable: Money;
}

export interface PayrollComplianceEngine {
  readonly countryCode: CountryCode;
  calculatePayroll(input: PayrollEmployeeInput): PayrollCalculationResult;
  calculateTermination(input: SeveranceCalculationInput): SeveranceCalculationResult;
}

export interface ElectronicInvoicePayload {
  companyId: string;
  invoiceId: string;
  documentTypeCode: string;
  fiscalSequence: string;
  currency: CurrencyCode;
  issueDate: Date;
  xmlDraft?: string;
}

export interface ElectronicInvoiceSubmissionResult {
  accepted: boolean;
  trackId?: string;
  securityCode?: string;
  signedXmlObjectKey?: string;
  statusMessage: string;
}

export interface ElectronicInvoicingProvider {
  readonly countryCode: CountryCode;
  submitInvoice(payload: ElectronicInvoicePayload): Promise<ElectronicInvoiceSubmissionResult>;
}

export interface StatutoryReportRequest {
  companyId: string;
  reportCode: string;
  period: string;
}

export interface StatutoryReportResult {
  reportCode: string;
  period: string;
  fileName: string;
  mimeType: string;
  content: string;
  recordCount: number;
}

export interface StatutoryReportGenerator {
  readonly countryCode: CountryCode;
  generateReport(request: StatutoryReportRequest): Promise<StatutoryReportResult>;
}
