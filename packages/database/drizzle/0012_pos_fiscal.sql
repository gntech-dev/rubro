ALTER TABLE "invoices" ADD COLUMN "emitter_tax_id" varchar(20);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "emitter_name" varchar(160);--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "fiscal_number" varchar(13);--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD CONSTRAINT "pos_receipts_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pos_receipts_invoice_uq" ON "pos_receipts" USING btree ("invoice_id");