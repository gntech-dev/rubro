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
import { supplierTypeEnum } from './enums.js';
import { companies } from './identity.js';

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    legalName: varchar('legal_name', { length: 160 }).notNull(),
    tradeName: varchar('trade_name', { length: 160 }),
    supplierType: supplierTypeEnum('supplier_type').notNull().default('FORMAL'),
    taxId: varchar('tax_id', { length: 32 }),
    email: varchar('email', { length: 160 }),
    phone: varchar('phone', { length: 32 }),
    address: text('address'),
    paymentTermsDays: integer('payment_terms_days').notNull().default(0),
    defaultItbisRetentionPercent: numeric('default_itbis_retention_percent', {
      precision: 18,
      scale: 4,
    })
      .notNull()
      .default('0.0000'),
    defaultIsrRetentionPercent: numeric('default_isr_retention_percent', {
      precision: 18,
      scale: 4,
    })
      .notNull()
      .default('0.0000'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('suppliers_company_tax_id_uq').on(table.companyId, table.taxId),
    index('suppliers_company_name_idx').on(table.companyId, table.legalName),
  ],
);
