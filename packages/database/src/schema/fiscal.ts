import {
  bigint,
  boolean,
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { ecfSubmissionStatusEnum, fiscalDocumentTypeEnum } from './enums.js';
import { companies } from './identity.js';

export const digitalCertificates = pgTable(
  'digital_certificates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    alias: varchar('alias', { length: 80 }).notNull(),
    subjectCn: varchar('subject_cn', { length: 160 }).notNull(),
    encryptedPfx: text('encrypted_pfx').notNull(),
    ivHex: varchar('iv_hex', { length: 32 }).notNull(),
    authTagHex: varchar('auth_tag_hex', { length: 32 }).notNull(),
    encryptedPassphrase: text('encrypted_passphrase').notNull(),
    passphraseIvHex: varchar('passphrase_iv_hex', { length: 32 }).notNull(),
    passphraseAuthTagHex: varchar('passphrase_auth_tag_hex', { length: 32 }).notNull(),
    fingerprintSha256: varchar('fingerprint_sha256', { length: 64 }).notNull(),
    validFrom: date('valid_from').notNull(),
    validTo: date('valid_to').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('digital_certificates_company_idx').on(table.companyId, table.isActive)],
);

export const fiscalSequences = pgTable(
  'fiscal_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    documentType: fiscalDocumentTypeEnum('document_type').notNull(),
    prefix: varchar('prefix', { length: 4 }).notNull(),
    startNumber: bigint('start_number', { mode: 'number' }).notNull(),
    endNumber: bigint('end_number', { mode: 'number' }).notNull(),
    currentNumber: bigint('current_number', { mode: 'number' }).notNull().default(0),
    expiresAt: date('expires_at').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('fiscal_sequences_company_type_uq').on(
      table.companyId,
      table.documentType,
      table.startNumber,
    ),
    index('fiscal_sequences_lookup_idx').on(table.companyId, table.documentType, table.isActive),
  ],
);

export const ecfSubmissions = pgTable(
  'ecf_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    invoiceId: uuid('invoice_id').notNull(),
    eNcf: varchar('e_ncf', { length: 13 }).notNull(),
    environment: varchar('environment', { length: 16 }).notNull().default('precert'),
    status: ecfSubmissionStatusEnum('status').notNull().default('QUEUED'),
    trackId: varchar('track_id', { length: 120 }),
    securityCode: varchar('security_code', { length: 12 }),
    signedXmlObjectKey: text('signed_xml_object_key'),
    riPdfObjectKey: text('ri_pdf_object_key'),
    dgiiResponse: jsonb('dgii_response').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ecf_submissions_invoice_idx').on(table.invoiceId),
    uniqueIndex('ecf_submissions_company_encf_uq').on(table.companyId, table.eNcf),
  ],
);

/**
 * Caché local del padrón diario de contribuyentes de la DGII (RNC / Cédula).
 * Permite búsquedas instantáneas y validación de estado fiscal sin depender de llamadas externas.
 */
export const dgiiTaxpayers = pgTable(
  'dgii_taxpayers',
  {
    taxId: varchar('tax_id', { length: 11 }).primaryKey(),
    legalName: varchar('legal_name', { length: 240 }).notNull(),
    commercialName: varchar('commercial_name', { length: 240 }),
    economicActivity: text('economic_activity'),
    registrationDate: varchar('registration_date', { length: 32 }),
    status: varchar('status', { length: 32 }).notNull().default('ACTIVO'),
    paymentRegime: varchar('payment_regime', { length: 64 }),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('dgii_taxpayers_legal_name_idx').on(table.legalName)],
);

