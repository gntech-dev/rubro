import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { customerFiscalClassificationEnum, fiscalDocumentTypeEnum } from './enums.js';
import { companies } from './identity.js';

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    legalName: varchar('legal_name', { length: 160 }).notNull(),
    tradeName: varchar('trade_name', { length: 160 }),
    taxId: varchar('tax_id', { length: 20 }),
    taxIdKind: varchar('tax_id_kind', { length: 16 }), // RNC | CEDULA
    fiscalClassification: customerFiscalClassificationEnum('fiscal_classification')
      .notNull()
      .default('FINAL_CONSUMER'),
    defaultEcfType: fiscalDocumentTypeEnum('default_ecf_type').notNull().default('E32'),
    email: varchar('email', { length: 160 }),
    phone: varchar('phone', { length: 32 }),
    address: text('address'),
    creditLimit: numeric('credit_limit', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    creditDays: integer('credit_days').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('customers_company_tax_id_uq').on(table.companyId, table.taxId),
    index('customers_company_name_idx').on(table.companyId, table.legalName),
  ],
);
