CREATE TYPE "public"."bank_statement_format" AS ENUM('CSV', 'OFX');--> statement-breakpoint
CREATE TYPE "public"."payment_allocation_doc_type" AS ENUM('INVOICE', 'SUPPLIER_BILL', 'CREDIT_NOTE', 'ADVANCE');--> statement-breakpoint
CREATE TYPE "public"."payment_direction" AS ENUM('INCOMING', 'OUTGOING');--> statement-breakpoint
CREATE TYPE "public"."payment_gateway_provider" AS ENUM('AZUL', 'CARDNET');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('CASH', 'BANK_TRANSFER_ACH', 'BANK_TRANSFER_LBTR', 'CHECK', 'CARD', 'AZUL', 'CARDNET', 'CREDIT_NOTE', 'ADVANCE');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('POSTED', 'VOIDED');--> statement-breakpoint
CREATE TYPE "public"."reconciliation_status" AS ENUM('UNMATCHED', 'MATCHED', 'IGNORED');--> statement-breakpoint
CREATE TYPE "public"."treasury_account_type" AS ENUM('BANK', 'PETTY_CASH');--> statement-breakpoint
CREATE TABLE "bank_statement_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"external_id" varchar(80) NOT NULL,
	"transaction_date" date NOT NULL,
	"reference" varchar(80) DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"status" "reconciliation_status" DEFAULT 'UNMATCHED' NOT NULL,
	"matched_payment_id" uuid
);
--> statement-breakpoint
CREATE TABLE "bank_statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"treasury_account_id" uuid NOT NULL,
	"format" "bank_statement_format" NOT NULL,
	"period_label" varchar(32) NOT NULL,
	"total_lines" numeric(18, 0) DEFAULT '0' NOT NULL,
	"matched_lines" numeric(18, 0) DEFAULT '0' NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiscal_void_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"document_type" varchar(4) NOT NULL,
	"ncf" varchar(13) NOT NULL,
	"void_date" date NOT NULL,
	"void_reason_code" varchar(2) NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "foreign_payment_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"supplier_id" uuid,
	"beneficiary_name" varchar(160) NOT NULL,
	"beneficiary_tax_id" varchar(40),
	"country_iso3" varchar(3) NOT NULL,
	"service_type" varchar(120) NOT NULL,
	"payment_date" date NOT NULL,
	"currency" "currency_code" DEFAULT 'USD' NOT NULL,
	"exchange_rate" numeric(18, 4) DEFAULT '60.0000' NOT NULL,
	"gross_amount" numeric(18, 4) NOT NULL,
	"gross_amount_dop" numeric(18, 4) NOT NULL,
	"isr_retention_rate_percent" numeric(18, 4) DEFAULT '27.0000' NOT NULL,
	"isr_retained_dop" numeric(18, 4) NOT NULL,
	"net_amount_dop" numeric(18, 4) NOT NULL,
	"e47_number" varchar(13),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"document_type" "payment_allocation_doc_type" NOT NULL,
	"document_id" uuid NOT NULL,
	"amount_applied" numeric(18, 4) NOT NULL,
	"fx_difference_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_gateway_intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"provider" "payment_gateway_provider" NOT NULL,
	"order_number" varchar(64) NOT NULL,
	"currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"status" varchar(32) DEFAULT 'PENDING' NOT NULL,
	"checkout_url" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"treasury_account_id" uuid NOT NULL,
	"payment_number" varchar(32) NOT NULL,
	"direction" "payment_direction" NOT NULL,
	"counterparty_id" uuid,
	"method" "payment_method" NOT NULL,
	"status" "payment_status" DEFAULT 'POSTED' NOT NULL,
	"currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"exchange_rate" numeric(18, 4) DEFAULT '1.0000' NOT NULL,
	"amount" numeric(18, 4) NOT NULL,
	"base_amount_dop" numeric(18, 4) NOT NULL,
	"fx_difference_dop" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"is_advance" boolean DEFAULT false NOT NULL,
	"payment_date" date NOT NULL,
	"reference" varchar(80),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "special_fiscal_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"document_type" "fiscal_document_type" NOT NULL,
	"e_ncf" varchar(13) NOT NULL,
	"expense_type_606" varchar(2) NOT NULL,
	"supplier_id" uuid,
	"vendor_name" varchar(160),
	"vendor_tax_id" varchar(20),
	"currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"exchange_rate" numeric(18, 4) DEFAULT '1.0000' NOT NULL,
	"subtotal" numeric(18, 4) NOT NULL,
	"itbis_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"itbis_retained" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"isr_retained" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"grand_total" numeric(18, 4) NOT NULL,
	"net_payable" numeric(18, 4) NOT NULL,
	"xml_payload" text NOT NULL,
	"issue_date" date NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "treasury_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(120) NOT NULL,
	"account_type" "treasury_account_type" NOT NULL,
	"bank_name" varchar(120),
	"account_number_masked" varchar(32),
	"currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"current_balance" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bank_statement_lines" ADD CONSTRAINT "bank_statement_lines_statement_id_bank_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."bank_statements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_statement_lines" ADD CONSTRAINT "bank_statement_lines_matched_payment_id_payments_id_fk" FOREIGN KEY ("matched_payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_treasury_account_id_treasury_accounts_id_fk" FOREIGN KEY ("treasury_account_id") REFERENCES "public"."treasury_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiscal_void_records" ADD CONSTRAINT "fiscal_void_records_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foreign_payment_records" ADD CONSTRAINT "foreign_payment_records_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foreign_payment_records" ADD CONSTRAINT "foreign_payment_records_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_gateway_intents" ADD CONSTRAINT "payment_gateway_intents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_gateway_intents" ADD CONSTRAINT "payment_gateway_intents_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_treasury_account_id_treasury_accounts_id_fk" FOREIGN KEY ("treasury_account_id") REFERENCES "public"."treasury_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "special_fiscal_documents" ADD CONSTRAINT "special_fiscal_documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "special_fiscal_documents" ADD CONSTRAINT "special_fiscal_documents_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury_accounts" ADD CONSTRAINT "treasury_accounts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_statement_lines_stmt_idx" ON "bank_statement_lines" USING btree ("statement_id");--> statement-breakpoint
CREATE INDEX "bank_statements_account_idx" ON "bank_statements" USING btree ("treasury_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fiscal_voids_company_ncf_uq" ON "fiscal_void_records" USING btree ("company_id","ncf");--> statement-breakpoint
CREATE INDEX "foreign_payments_company_date_idx" ON "foreign_payment_records" USING btree ("company_id","payment_date");--> statement-breakpoint
CREATE INDEX "payment_allocations_payment_idx" ON "payment_allocations" USING btree ("payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gateway_intents_company_order_uq" ON "payment_gateway_intents" USING btree ("company_id","provider","order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_company_number_uq" ON "payments" USING btree ("company_id","payment_number");--> statement-breakpoint
CREATE INDEX "payments_company_date_idx" ON "payments" USING btree ("company_id","payment_date");--> statement-breakpoint
CREATE UNIQUE INDEX "special_fiscal_docs_company_encf_uq" ON "special_fiscal_documents" USING btree ("company_id","e_ncf");--> statement-breakpoint
CREATE UNIQUE INDEX "treasury_accounts_company_code_uq" ON "treasury_accounts" USING btree ("company_id","code");