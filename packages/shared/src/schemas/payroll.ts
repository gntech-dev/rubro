import { z } from 'zod';

export const employeeStatusSchema = z.enum(['ACTIVE', 'ON_LEAVE', 'TERMINATED']);
export const payrollFrequencySchema = z.enum(['BIWEEKLY', 'MONTHLY']);
export const payrollNoveltyTypeSchema = z.enum([
  'BONUS',
  'OVERTIME',
  'COMMISSION',
  'LOAN_DEDUCTION',
  'ABSENCE',
  'VACATION',
  'OTHER_EARNING',
  'OTHER_DEDUCTION',
]);

export const createEmployeeSchema = z.object({
  companyId: z.string().min(1),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  cedula: z.string().trim().min(11).max(15),
  nss: z.string().trim().max(20).optional(),
  email: z.string().email().optional(),
  phone: z.string().trim().max(32).optional(),
  position: z.string().trim().min(1).max(100),
  department: z.string().trim().max(80).default('GENERAL'),
  hireDate: z.string().min(10).max(32),
  monthlySalaryDop: z.string().regex(/^\d+(\.\d{1,4})?$/),
  payFrequency: payrollFrequencySchema.default('MONTHLY'),
  afpProvider: z.string().trim().max(80).optional(),
  arsProvider: z.string().trim().max(80).optional(),
  bankName: z.string().trim().max(100).optional(),
  bankAccountNumber: z.string().trim().max(40).optional(),
  bankAccountType: z.enum(['SAVINGS', 'CHECKING']).default('SAVINGS'),
  dependentsCount: z.number().int().min(0).max(20).default(0),
  riskRatePercent: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const updateEmployeeSchema = z.object({
  position: z.string().trim().min(1).max(100).optional(),
  department: z.string().trim().max(80).optional(),
  monthlySalaryDop: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  payFrequency: payrollFrequencySchema.optional(),
  afpProvider: z.string().trim().max(80).optional(),
  arsProvider: z.string().trim().max(80).optional(),
  bankName: z.string().trim().max(100).optional(),
  bankAccountNumber: z.string().trim().max(40).optional(),
  bankAccountType: z.enum(['SAVINGS', 'CHECKING']).optional(),
  dependentsCount: z.number().int().min(0).max(20).optional(),
  status: employeeStatusSchema.optional(),
  terminationDate: z.string().min(10).max(32).optional(),
  effectiveDate: z.string().min(10).max(32).optional(),
  notes: z.string().trim().max(300).optional(),
});

export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

export const createPayrollNoveltySchema = z.object({
  companyId: z.string().min(1),
  employeeId: z.string().min(1),
  periodLabel: z.string().trim().min(4).max(16),
  noveltyType: payrollNoveltyTypeSchema,
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  description: z.string().trim().max(240).optional(),
});

export type CreatePayrollNoveltyInput = z.infer<typeof createPayrollNoveltySchema>;

export const runPayrollSchema = z.object({
  companyId: z.string().min(1),
  periodLabel: z.string().trim().min(4).max(16),
  periodStart: z.string().min(10).max(32),
  periodEnd: z.string().min(10).max(32),
  frequency: payrollFrequencySchema.default('MONTHLY'),
  payDate: z.string().min(10).max(32),
  employeeIds: z.array(z.string().min(1)).optional(),
});

export type RunPayrollInput = z.infer<typeof runPayrollSchema>;

export const christmasBonusCalcSchema = z.object({
  totalOrdinaryEarningsInYear: z.string().regex(/^\d+(\.\d{1,4})?$/),
  asOfDate: z.string().min(10).max(32).optional(),
});

export const vacationCalcSchema = z.object({
  monthlySalaryDop: z.string().regex(/^\d+(\.\d{1,4})?$/),
  yearsOfService: z.number().int().min(0).max(60),
});

export const profitSharingCalcSchema = z.object({
  monthlySalaryDop: z.string().regex(/^\d+(\.\d{1,4})?$/),
  yearsOfService: z.number().int().min(0).max(60),
  companyNetProfitPoolDop: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  totalEligiblePayrollWeight: z.number().positive().optional(),
});

export const severanceCalcSchema = z.object({
  monthlySalaryDop: z.string().regex(/^\d+(\.\d{1,4})?$/),
  yearsOfService: z.number().int().min(0).max(60),
  monthsRemainder: z.number().int().min(0).max(11),
  includeNotice: z.boolean().default(true),
  includeSeverance: z.boolean().default(true),
  unusedVacationDays: z.number().min(0).max(60).default(0),
  monthsWorkedInCurrentYearForChristmas: z.number().min(0).max(12).default(0),
});
