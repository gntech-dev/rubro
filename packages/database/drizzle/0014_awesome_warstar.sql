CREATE TABLE "pos_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"receipt_id" uuid NOT NULL,
	"receipt_number" varchar(32) NOT NULL,
	"return_number" varchar(32) NOT NULL,
	"return_type" varchar(16) NOT NULL,
	"reason" text NOT NULL,
	"session_id" uuid NOT NULL,
	"refund_session_id" uuid,
	"authorized_by" text NOT NULL,
	"authorized_by_name" varchar(120) NOT NULL,
	"journal_entry_id" uuid,
	"subtotal" numeric(18, 4) NOT NULL,
	"tax_total" numeric(18, 4) NOT NULL,
	"discount_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"grand_total" numeric(18, 4) NOT NULL,
	"refund_method" varchar(20) NOT NULL,
	"refund_payments_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lines_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cost_reversed" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"request_key" varchar(128),
	"request_hash" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_receipt_id_pos_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."pos_receipts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_session_id_pos_cash_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."pos_cash_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_refund_session_id_pos_cash_sessions_id_fk" FOREIGN KEY ("refund_session_id") REFERENCES "public"."pos_cash_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_authorized_by_users_id_fk" FOREIGN KEY ("authorized_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_returns" ADD CONSTRAINT "pos_returns_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pos_returns_company_num_uq" ON "pos_returns" USING btree ("company_id","return_number");--> statement-breakpoint
CREATE UNIQUE INDEX "pos_returns_request_uq" ON "pos_returns" USING btree ("company_id","request_key");--> statement-breakpoint
CREATE INDEX "pos_returns_company_receipt_idx" ON "pos_returns" USING btree ("company_id","receipt_id");