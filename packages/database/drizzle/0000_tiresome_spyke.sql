CREATE TYPE "public"."audit_action" AS ENUM('CREATE', 'UPDATE', 'DELETE', 'ISSUE', 'VOID', 'PAY', 'APPROVE', 'LOGIN');--> statement-breakpoint
CREATE TYPE "public"."company_role" AS ENUM('OWNER', 'ADMIN', 'ACCOUNTANT', 'SALES', 'WAREHOUSE', 'HR', 'CASHIER');--> statement-breakpoint
CREATE TYPE "public"."currency_code" AS ENUM('DOP', 'USD');--> statement-breakpoint
CREATE TYPE "public"."customer_fiscal_classification" AS ENUM('FINAL_CONSUMER', 'CREDITO_FISCAL', 'GUBERNAMENTAL', 'REGIMEN_ESPECIAL', 'EXPORTACION');--> statement-breakpoint
CREATE TYPE "public"."ecf_submission_status" AS ENUM('QUEUED', 'SUBMITTED', 'ACCEPTED', 'ACCEPTED_CONDITIONAL', 'REJECTED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."fiscal_document_type" AS ENUM('E31', 'E32', 'E33', 'E34', 'E41', 'E43', 'E44', 'E45', 'E46', 'E47', 'B01', 'B02', 'B03', 'B04', 'B11', 'B13', 'B14', 'B15', 'B16', 'B17');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('DRAFT', 'ISSUED_PENDING_DGII', 'ACCEPTED', 'ACCEPTED_CONDITIONAL', 'REJECTED', 'VOIDED');--> statement-breakpoint
CREATE TYPE "public"."item_type" AS ENUM('PRODUCT', 'SERVICE');--> statement-breakpoint
CREATE TYPE "public"."quote_status" AS ENUM('DRAFT', 'SENT', 'ACCEPTED', 'CONVERTED', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."tax_category" AS ENUM('STANDARD', 'REDUCED', 'ZERO', 'EXEMPT');--> statement-breakpoint
CREATE TYPE "public"."tax_regime" AS ENUM('ORDINARIO', 'RST_INGRESOS', 'RST_COMPRAS', 'EXENTO');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"actor_user_id" text,
	"module" varchar(64) NOT NULL,
	"entity_type" varchar(64) NOT NULL,
	"entity_id" varchar(64) NOT NULL,
	"action" "audit_action" NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" varchar(120) NOT NULL,
	"address" text,
	"phone" varchar(32),
	"is_main" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_name" varchar(160) NOT NULL,
	"trade_name" varchar(160),
	"tax_id" varchar(20) NOT NULL,
	"tax_regime" "tax_regime" DEFAULT 'ORDINARIO' NOT NULL,
	"country_code" varchar(2) DEFAULT 'DO' NOT NULL,
	"default_currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"timezone" varchar(64) DEFAULT 'America/Santo_Domingo' NOT NULL,
	"electronic_invoicing_enabled" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"branch_id" uuid,
	"role" "company_role" DEFAULT 'ADMIN' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" varchar(120) NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payroll_parameters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" varchar(2) DEFAULT 'DO' NOT NULL,
	"parameter_key" varchar(64) NOT NULL,
	"numeric_value" numeric(18, 4) NOT NULL,
	"unit" varchar(24) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"legal_reference" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_parameters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" varchar(2) DEFAULT 'DO' NOT NULL,
	"parameter_key" varchar(64) NOT NULL,
	"tax_category" varchar(32) NOT NULL,
	"rate_percent" numeric(18, 4) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"legal_reference" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"legal_name" varchar(160) NOT NULL,
	"trade_name" varchar(160),
	"tax_id" varchar(20),
	"tax_id_kind" varchar(16),
	"fiscal_classification" "customer_fiscal_classification" DEFAULT 'FINAL_CONSUMER' NOT NULL,
	"default_ecf_type" "fiscal_document_type" DEFAULT 'E32' NOT NULL,
	"email" varchar(160),
	"phone" varchar(32),
	"address" text,
	"credit_limit" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"credit_days" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"sku" varchar(64) NOT NULL,
	"barcode" varchar(64),
	"name" varchar(160) NOT NULL,
	"description" text,
	"item_type" "item_type" DEFAULT 'PRODUCT' NOT NULL,
	"unit_of_measure" varchar(24) DEFAULT 'UND' NOT NULL,
	"unit_price" numeric(18, 4) NOT NULL,
	"reference_cost" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"tax_category" "tax_category" DEFAULT 'STANDARD' NOT NULL,
	"price_includes_tax" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "digital_certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"alias" varchar(80) NOT NULL,
	"subject_cn" varchar(160) NOT NULL,
	"encrypted_pfx" text NOT NULL,
	"iv_hex" varchar(32) NOT NULL,
	"auth_tag_hex" varchar(32) NOT NULL,
	"encrypted_passphrase" text NOT NULL,
	"passphrase_iv_hex" varchar(32) NOT NULL,
	"passphrase_auth_tag_hex" varchar(32) NOT NULL,
	"fingerprint_sha256" varchar(64) NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ecf_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"e_ncf" varchar(13) NOT NULL,
	"environment" varchar(16) DEFAULT 'precert' NOT NULL,
	"status" "ecf_submission_status" DEFAULT 'QUEUED' NOT NULL,
	"track_id" varchar(120),
	"security_code" varchar(12),
	"signed_xml_object_key" text,
	"ri_pdf_object_key" text,
	"dgii_response" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiscal_sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"document_type" "fiscal_document_type" NOT NULL,
	"prefix" varchar(4) NOT NULL,
	"start_number" bigint NOT NULL,
	"end_number" bigint NOT NULL,
	"current_number" bigint DEFAULT 0 NOT NULL,
	"expires_at" date NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"line_number" integer NOT NULL,
	"item_id" uuid,
	"name" varchar(160) NOT NULL,
	"description" text,
	"item_type" "item_type" DEFAULT 'PRODUCT' NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	"unit_price" numeric(18, 4) NOT NULL,
	"discount_rate_percent" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"tax_category" "tax_category" DEFAULT 'STANDARD' NOT NULL,
	"taxable_amount" numeric(18, 4) NOT NULL,
	"tax_amount" numeric(18, 4) NOT NULL,
	"line_total" numeric(18, 4) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"customer_id" uuid,
	"document_type" "fiscal_document_type" DEFAULT 'E32' NOT NULL,
	"e_ncf" varchar(13) NOT NULL,
	"status" "invoice_status" DEFAULT 'ISSUED_PENDING_DGII' NOT NULL,
	"currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"exchange_rate" numeric(18, 4) DEFAULT '1.0000' NOT NULL,
	"payment_type" varchar(4) DEFAULT '1' NOT NULL,
	"reference_invoice_id" uuid,
	"modification_code" varchar(4),
	"modification_reason" text,
	"subtotal" numeric(18, 4) NOT NULL,
	"discount_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"tax_total" numeric(18, 4) NOT NULL,
	"grand_total" numeric(18, 4) NOT NULL,
	"security_code" varchar(12),
	"qr_url" text,
	"issue_date" timestamp with time zone DEFAULT now() NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quote_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"line_number" integer NOT NULL,
	"item_id" uuid,
	"name" varchar(160) NOT NULL,
	"description" text,
	"item_type" "item_type" DEFAULT 'PRODUCT' NOT NULL,
	"quantity" numeric(18, 4) NOT NULL,
	"unit_price" numeric(18, 4) NOT NULL,
	"discount_rate_percent" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"tax_category" "tax_category" DEFAULT 'STANDARD' NOT NULL,
	"tax_amount" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"line_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"quote_number" varchar(32) NOT NULL,
	"status" "quote_status" DEFAULT 'DRAFT' NOT NULL,
	"currency" "currency_code" DEFAULT 'DOP' NOT NULL,
	"valid_until" date,
	"subtotal" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"discount_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"tax_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"grand_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"notes" text,
	"converted_invoice_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "digital_certificates" ADD CONSTRAINT "digital_certificates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ecf_submissions" ADD CONSTRAINT "ecf_submissions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiscal_sequences" ADD CONSTRAINT "fiscal_sequences_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_company_created_idx" ON "audit_logs" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "branches_company_code_uq" ON "branches" USING btree ("company_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "companies_tax_id_uq" ON "companies" USING btree ("tax_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_company_user_uq" ON "memberships" USING btree ("company_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouses_company_code_uq" ON "warehouses" USING btree ("company_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_parameters_key_effective_uq" ON "payroll_parameters" USING btree ("country_code","parameter_key","effective_from");--> statement-breakpoint
CREATE INDEX "payroll_parameters_effective_idx" ON "payroll_parameters" USING btree ("country_code","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_parameters_key_effective_uq" ON "tax_parameters" USING btree ("country_code","parameter_key","effective_from");--> statement-breakpoint
CREATE INDEX "tax_parameters_effective_idx" ON "tax_parameters" USING btree ("country_code","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "customers_company_tax_id_uq" ON "customers" USING btree ("company_id","tax_id");--> statement-breakpoint
CREATE INDEX "customers_company_name_idx" ON "customers" USING btree ("company_id","legal_name");--> statement-breakpoint
CREATE UNIQUE INDEX "items_company_sku_uq" ON "items" USING btree ("company_id","sku");--> statement-breakpoint
CREATE INDEX "items_company_name_idx" ON "items" USING btree ("company_id","name");--> statement-breakpoint
CREATE INDEX "digital_certificates_company_idx" ON "digital_certificates" USING btree ("company_id","is_active");--> statement-breakpoint
CREATE INDEX "ecf_submissions_invoice_idx" ON "ecf_submissions" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ecf_submissions_company_encf_uq" ON "ecf_submissions" USING btree ("company_id","e_ncf");--> statement-breakpoint
CREATE UNIQUE INDEX "fiscal_sequences_company_type_uq" ON "fiscal_sequences" USING btree ("company_id","document_type","start_number");--> statement-breakpoint
CREATE INDEX "fiscal_sequences_lookup_idx" ON "fiscal_sequences" USING btree ("company_id","document_type","is_active");--> statement-breakpoint
CREATE INDEX "invoice_lines_invoice_idx" ON "invoice_lines" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_company_encf_uq" ON "invoices" USING btree ("company_id","e_ncf");--> statement-breakpoint
CREATE INDEX "invoices_company_issue_idx" ON "invoices" USING btree ("company_id","issue_date");--> statement-breakpoint
CREATE INDEX "quote_lines_quote_idx" ON "quote_lines" USING btree ("quote_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quotes_company_number_uq" ON "quotes" USING btree ("company_id","quote_number");