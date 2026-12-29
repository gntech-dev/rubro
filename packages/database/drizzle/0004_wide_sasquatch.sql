CREATE TYPE "public"."account_category" AS ENUM('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');--> statement-breakpoint
CREATE TYPE "public"."cash_register_session_status" AS ENUM('OPEN', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."journal_source_type" AS ENUM('MANUAL', 'SALE', 'PURCHASE', 'PAYMENT', 'INVENTORY', 'PAYROLL', 'POS');--> statement-breakpoint
CREATE TYPE "public"."normal_balance" AS ENUM('DEBIT', 'CREDIT');--> statement-breakpoint
CREATE TABLE "chart_of_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"code" varchar(20) NOT NULL,
	"name" varchar(120) NOT NULL,
	"category" "account_category" NOT NULL,
	"normal_balance" "normal_balance" NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"entry_number" varchar(32) NOT NULL,
	"entry_date" date NOT NULL,
	"source_type" "journal_source_type" DEFAULT 'MANUAL' NOT NULL,
	"reference_id" varchar(64),
	"description" varchar(240) NOT NULL,
	"total_debit" numeric(18, 4) NOT NULL,
	"total_credit" numeric(18, 4) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_entry_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journal_entry_id" uuid NOT NULL,
	"account_code" varchar(20) NOT NULL,
	"description" varchar(240),
	"debit" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"credit" numeric(18, 4) DEFAULT '0.0000' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pos_cash_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"register_code" varchar(32) NOT NULL,
	"cashier_name" varchar(100) NOT NULL,
	"status" "cash_register_session_status" DEFAULT 'OPEN' NOT NULL,
	"opening_cash_dop" numeric(18, 4) NOT NULL,
	"cash_sales_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"expected_cash_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"counted_cash_dop" numeric(18, 4),
	"difference_dop" numeric(18, 4),
	"notes" text,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pos_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"receipt_number" varchar(32) NOT NULL,
	"payment_method" varchar(20) NOT NULL,
	"subtotal" numeric(18, 4) NOT NULL,
	"tax_total" numeric(18, 4) NOT NULL,
	"grand_total" numeric(18, 4) NOT NULL,
	"amount_tendered" numeric(18, 4) NOT NULL,
	"change_amount" numeric(18, 4) NOT NULL,
	"items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ticket_58mm" text NOT NULL,
	"ticket_80mm" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entry_lines" ADD CONSTRAINT "journal_entry_lines_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_cash_sessions" ADD CONSTRAINT "pos_cash_sessions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD CONSTRAINT "pos_receipts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD CONSTRAINT "pos_receipts_session_id_pos_cash_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."pos_cash_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chart_of_accounts_company_code_uq" ON "chart_of_accounts" USING btree ("company_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "journal_entries_company_num_uq" ON "journal_entries" USING btree ("company_id","entry_number");--> statement-breakpoint
CREATE INDEX "journal_entries_company_date_idx" ON "journal_entries" USING btree ("company_id","entry_date");--> statement-breakpoint
CREATE INDEX "journal_entry_lines_entry_idx" ON "journal_entry_lines" USING btree ("journal_entry_id");--> statement-breakpoint
CREATE INDEX "pos_cash_sessions_company_idx" ON "pos_cash_sessions" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_receipts_company_num_uq" ON "pos_receipts" USING btree ("company_id","receipt_number");