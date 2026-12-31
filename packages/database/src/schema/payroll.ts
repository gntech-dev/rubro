import {
  boolean,
  date,
  index,
  integer, jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  employeeStatusEnum,
  laborNoveltyEventEnum,
  payrollFrequencyEnum,
  payrollNoveltyTypeEnum,
  payrollRunStatusEnum,
} from './enums.js';
import { companies } from './identity.js';

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    firstName: varchar('first_name', { length: 80 }).notNull(),
    lastName: varchar('last_name', { length: 80 }).notNull(),
    cedula: varchar('cedula', { length: 15 }).notNull(),
    nss: varchar('nss', { length: 20 }),
    email: varchar('email', { length: 160 }),
    phone: varchar('phone', { length: 32 }),
    position: varchar('position', { length: 100 }).notNull(),
    department: varchar('department', { length: 80 }).notNull().default('GENERAL'),
    hireDate: date('hire_date').notNull(),
    terminationDate: date('termination_date'),
    status: employeeStatusEnum('status').notNull().default('ACTIVE'),
    monthlySalaryDop: numeric('monthly_salary_dop', { precision: 18, scale: 4 }).notNull(),
    payFrequency: payrollFrequencyEnum('pay_frequency').notNull().default('MONTHLY'),
    afpProvider: varchar('afp_provider', { length: 80 }),
    arsProvider: varchar('ars_provider', { length: 80 }),
    bankName: varchar('bank_name', { length: 100 }),
    bankAccountNumber: varchar('bank_account_number', { length: 40 }),
    bankAccountType: varchar('bank_account_type', { length: 16 }).notNull().default('SAVINGS'),
    dependentsCount: integer('dependents_count').notNull().default(0),
    riskRatePercent: numeric('risk_rate_percent', { precision: 18, scale: 4 })
      .notNull()
      .default('1.1000'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('employees_company_cedula_uq').on(table.companyId, table.cedula),
    index('employees_company_status_idx').on(table.companyId, table.status),
  ],
);

export const payrollNovelties = pgTable(
  'payroll_novelties',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    periodLabel: varchar('period_label', { length: 16 }).notNull(),
    noveltyType: payrollNoveltyTypeEnum('novelty_type').notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    description: varchar('description', { length: 240 }),
    appliedInRun: boolean('applied_in_run').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('payroll_novelties_period_idx').on(table.companyId, table.periodLabel)],
);

export const payrollRuns = pgTable(
  'payroll_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    runNumber: varchar('run_number', { length: 32 }).notNull(),
    periodLabel: varchar('period_label', { length: 16 }).notNull(),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    payDate: date('pay_date').notNull(),
    frequency: payrollFrequencyEnum('frequency').notNull().default('MONTHLY'),
    status: payrollRunStatusEnum('status').notNull().default('APPROVED'),
    employeeCount: integer('employee_count').notNull().default(0),
    grossTotalDop: numeric('gross_total_dop', { precision: 18, scale: 4 }).notNull(),
    employeeTssTotalDop: numeric('employee_tss_total_dop', { precision: 18, scale: 4 }).notNull(),
    employerTssTotalDop: numeric('employer_tss_total_dop', { precision: 18, scale: 4 }).notNull(),
    isrTotalDop: numeric('isr_total_dop', { precision: 18, scale: 4 }).notNull(),
    otherDeductionsTotalDop: numeric('other_deductions_total_dop', {
      precision: 18,
      scale: 4,
    })
      .notNull()
      .default('0.0000'),
    netTotalDop: numeric('net_total_dop', { precision: 18, scale: 4 }).notNull(),
    totalEmployerCostDop: numeric('total_employer_cost_dop', { precision: 18, scale: 4 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payroll_runs_company_number_uq').on(table.companyId, table.runNumber),
    index('payroll_runs_company_period_idx').on(table.companyId, table.periodLabel),
  ],
);

export const payrollRunLines = pgTable(
  'payroll_run_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    payrollRunId: uuid('payroll_run_id')
      .notNull()
      .references(() => payrollRuns.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'restrict' }),
    employeeSnapshot: jsonb('employee_snapshot').$type<{
      employeeName: string; cedula: string; nss?: string; position: string;
      bankName?: string; bankAccountNumber?: string; bankAccountType: 'SAVINGS' | 'CHECKING';
    }>(),
    baseSalaryDop: numeric('base_salary_dop', { precision: 18, scale: 4 }).notNull(),
    extraEarningsDop: numeric('extra_earnings_dop', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    grossTotalDop: numeric('gross_total_dop', { precision: 18, scale: 4 }).notNull(),
    employeeAfpDop: numeric('employee_afp_dop', { precision: 18, scale: 4 }).notNull(),
    employeeSfsDop: numeric('employee_sfs_dop', { precision: 18, scale: 4 }).notNull(),
    isrWithheldDop: numeric('isr_withheld_dop', { precision: 18, scale: 4 }).notNull(),
    otherDeductionsDop: numeric('other_deductions_dop', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    employerAfpDop: numeric('employer_afp_dop', { precision: 18, scale: 4 }).notNull(),
    employerSfsDop: numeric('employer_sfs_dop', { precision: 18, scale: 4 }).notNull(),
    employerSrlDop: numeric('employer_srl_dop', { precision: 18, scale: 4 }).notNull(),
    employerInfotepDop: numeric('employer_infotep_dop', { precision: 18, scale: 4 }).notNull(),
    netPayDop: numeric('net_pay_dop', { precision: 18, scale: 4 }).notNull(),
    totalEmployerCostDop: numeric('total_employer_cost_dop', { precision: 18, scale: 4 }).notNull(),
  },
  (table) => [index('payroll_run_lines_run_idx').on(table.payrollRunId)],
);

export const employeeLaborEvents = pgTable(
  'employee_labor_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    eventType: laborNoveltyEventEnum('event_type').notNull(),
    effectiveDate: date('effective_date').notNull(),
    previousSalaryDop: numeric('previous_salary_dop', { precision: 18, scale: 4 }),
    newSalaryDop: numeric('new_salary_dop', { precision: 18, scale: 4 }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('employee_labor_events_company_date_idx').on(table.companyId, table.effectiveDate)],
);
