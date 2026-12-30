CREATE TABLE "dgii_taxpayers" (
	"tax_id" varchar(11) PRIMARY KEY NOT NULL,
	"legal_name" varchar(240) NOT NULL,
	"commercial_name" varchar(240),
	"economic_activity" text,
	"registration_date" varchar(32),
	"status" varchar(32) DEFAULT 'ACTIVO' NOT NULL,
	"payment_regime" varchar(64),
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "dgii_taxpayers_legal_name_idx" ON "dgii_taxpayers" USING btree ("legal_name");