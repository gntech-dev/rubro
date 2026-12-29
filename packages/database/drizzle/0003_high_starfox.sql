CREATE TYPE "public"."employee_status" AS ENUM('ACTIVE', 'ON_LEAVE', 'TERMINATED');--> statement-breakpoint
CREATE TYPE "public"."labor_novelty_event" AS ENUM('HIRE', 'SALARY_CHANGE', 'TERMINATION');--> statement-breakpoint
CREATE TYPE "public"."payroll_frequency" AS ENUM('BIWEEKLY', 'MONTHLY');--> statement-breakpoint
CREATE TYPE "public"."payroll_novelty_type" AS ENUM('BONUS', 'OVERTIME', 'COMMISSION', 'LOAN_DEDUCTION', 'ABSENCE', 'VACATION', 'OTHER_EARNING', 'OTHER_DEDUCTION');--> statement-breakpoint
CREATE TYPE "public"."payroll_run_status" AS ENUM('DRAFT', 'APPROVED', 'PAID', 'VOIDED');--> statement-breakpoint
CREATE TABLE "employee_labor_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"event_type" "labor_novelty_event" NOT NULL,
	"effective_date" date NOT NULL,
	"previous_salary_dop" numeric(18, 4),
	"new_salary_dop" numeric(18, 4),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"first_name" varchar(80) NOT NULL,
	"last_name" varchar(80) NOT NULL,
	"cedula" varchar(15) NOT NULL,
	"nss" varchar(20),
	"email" varchar(160),
	"phone" varchar(32),
	"position" varchar(100) NOT NULL,
	"department" varchar(80) DEFAULT 'GENERAL' NOT NULL,
	"hire_date" date NOT NULL,
	"termination_date" date,
	"status" "employee_status" DEFAULT 'ACTIVE' NOT NULL,
	"monthly_salary_dop" numeric(18, 4) NOT NULL,
	"pay_frequency" "payroll_frequency" DEFAULT 'MONTHLY' NOT NULL,
	"afp_provider" varchar(80),
	"ars_provider" varchar(80),
	"bank_name" varchar(100),
	"bank_account_number" varchar(40),
	"bank_account_type" varchar(16) DEFAULT 'SAVINGS' NOT NULL,
	"dependents_count" integer DEFAULT 0 NOT NULL,
	"risk_rate_percent" numeric(18, 4) DEFAULT '1.1000' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payroll_novelties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"period_label" varchar(16) NOT NULL,
	"novelty_type" "payroll_novelty_type" NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"description" varchar(240),
	"applied_in_run" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payroll_run_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payroll_run_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"base_salary_dop" numeric(18, 4) NOT NULL,
	"extra_earnings_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"gross_total_dop" numeric(18, 4) NOT NULL,
	"employee_afp_dop" numeric(18, 4) NOT NULL,
	"employee_sfs_dop" numeric(18, 4) NOT NULL,
	"isr_withheld_dop" numeric(18, 4) NOT NULL,
	"other_deductions_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"employer_afp_dop" numeric(18, 4) NOT NULL,
	"employer_sfs_dop" numeric(18, 4) NOT NULL,
	"employer_srl_dop" numeric(18, 4) NOT NULL,
	"employer_infotep_dop" numeric(18, 4) NOT NULL,
	"net_pay_dop" numeric(18, 4) NOT NULL,
	"total_employer_cost_dop" numeric(18, 4) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payroll_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"run_number" varchar(32) NOT NULL,
	"period_label" varchar(16) NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"pay_date" date NOT NULL,
	"frequency" "payroll_frequency" DEFAULT 'MONTHLY' NOT NULL,
	"status" "payroll_run_status" DEFAULT 'APPROVED' NOT NULL,
	"employee_count" integer DEFAULT 0 NOT NULL,
	"gross_total_dop" numeric(18, 4) NOT NULL,
	"employee_tss_total_dop" numeric(18, 4) NOT NULL,
	"employer_tss_total_dop" numeric(18, 4) NOT NULL,
	"isr_total_dop" numeric(18, 4) NOT NULL,
	"other_deductions_total_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"net_total_dop" numeric(18, 4) NOT NULL,
	"total_employer_cost_dop" numeric(18, 4) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employee_labor_events" ADD CONSTRAINT "employee_labor_events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_labor_events" ADD CONSTRAINT "employee_labor_events_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_novelties" ADD CONSTRAINT "payroll_novelties_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_novelties" ADD CONSTRAINT "payroll_novelties_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_run_lines" ADD CONSTRAINT "payroll_run_lines_payroll_run_id_payroll_runs_id_fk" FOREIGN KEY ("payroll_run_id") REFERENCES "public"."payroll_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_run_lines" ADD CONSTRAINT "payroll_run_lines_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employee_labor_events_company_date_idx" ON "employee_labor_events" USING btree ("company_id","effective_date");--> statement-breakpoint
CREATE UNIQUE INDEX "employees_company_cedula_uq" ON "employees" USING btree ("company_id","cedula");--> statement-breakpoint
CREATE INDEX "employees_company_status_idx" ON "employees" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "payroll_novelties_period_idx" ON "payroll_novelties" USING btree ("company_id","period_label");--> statement-breakpoint
CREATE INDEX "payroll_run_lines_run_idx" ON "payroll_run_lines" USING btree ("payroll_run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_runs_company_number_uq" ON "payroll_runs" USING btree ("company_id","run_number");--> statement-breakpoint
CREATE INDEX "payroll_runs_company_period_idx" ON "payroll_runs" USING btree ("company_id","period_label");