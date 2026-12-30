ALTER TABLE "pos_cash_sessions" ADD COLUMN "cashier_user_id" text;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "journal_entry_id" uuid;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "request_key" varchar(128);--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "request_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "pos_cash_sessions" ADD CONSTRAINT "pos_cash_sessions_cashier_user_id_users_id_fk" FOREIGN KEY ("cashier_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD CONSTRAINT "pos_receipts_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pos_one_open_register" ON "pos_cash_sessions" USING btree ("company_id",upper(trim("register_code"))) WHERE "pos_cash_sessions"."status" = 'OPEN';--> statement-breakpoint
CREATE UNIQUE INDEX "pos_receipts_request_uq" ON "pos_receipts" USING btree ("company_id","request_key");