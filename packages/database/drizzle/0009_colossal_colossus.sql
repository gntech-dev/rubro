ALTER TABLE "pos_receipts" ADD COLUMN "discount_total" numeric(18, 4) DEFAULT '0.0000' NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "discount_reason" text;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "discount_authorized_by" text;--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD COLUMN "discount_authorized_by_name" varchar(120);--> statement-breakpoint
ALTER TABLE "pos_receipts" ADD CONSTRAINT "pos_receipts_discount_authorized_by_users_id_fk" FOREIGN KEY ("discount_authorized_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;