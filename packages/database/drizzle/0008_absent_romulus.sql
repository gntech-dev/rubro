ALTER TABLE "pos_receipts" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "customer_name" varchar(160);--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "customer_tax_id" varchar(20);--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD CONSTRAINT "pos_receipts_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pos_receipts_company_customer_idx" ON "pos_receipts" USING btree ("company_id","customer_id");