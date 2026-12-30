import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { auditActionEnum, companyRoleEnum, currencyCodeEnum, taxRegimeEnum } from './enums.js';

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    legalName: varchar('legal_name', { length: 160 }).notNull(),
    tradeName: varchar('trade_name', { length: 160 }),
    taxId: varchar('tax_id', { length: 20 }).notNull(),
    address: text('address'),
    phone: varchar('phone', { length: 32 }),
    email: varchar('email', { length: 160 }),
    logoUrl: text('logo_url'),
    taxRegime: taxRegimeEnum('tax_regime').notNull().default('ORDINARIO'),
    countryCode: varchar('country_code', { length: 2 }).notNull().default('DO'),
    defaultCurrency: currencyCodeEnum('default_currency').notNull().default('DOP'),
    timezone: varchar('timezone', { length: 64 }).notNull().default('America/Santo_Domingo'),
    electronicInvoicingEnabled: boolean('electronic_invoicing_enabled').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('companies_tax_id_uq').on(table.taxId)],
);

export const branches = pgTable(
  'branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 24 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    address: text('address'),
    phone: varchar('phone', { length: 32 }),
    isMain: boolean('is_main').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('branches_company_code_uq').on(table.companyId, table.code)],
);

export const warehouses = pgTable(
  'warehouses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 24 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('warehouses_company_code_uq').on(table.companyId, table.code)],
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    role: companyRoleEnum('role').notNull().default('ADMIN'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('memberships_company_user_uq').on(table.companyId, table.userId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    module: varchar('module', { length: 64 }).notNull(),
    entityType: varchar('entity_type', { length: 64 }).notNull(),
    entityId: varchar('entity_id', { length: 64 }).notNull(),
    action: auditActionEnum('action').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: varchar('ip_address', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_company_created_idx').on(table.companyId, table.createdAt),
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
  ],
);
