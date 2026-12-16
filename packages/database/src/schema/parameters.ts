import {
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taxParameters = pgTable(
  'tax_parameters',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    countryCode: varchar('country_code', { length: 2 }).notNull().default('DO'),
    parameterKey: varchar('parameter_key', { length: 64 }).notNull(),
    taxCategory: varchar('tax_category', { length: 32 }).notNull(),
    ratePercent: numeric('rate_percent', { precision: 18, scale: 4 }).notNull(),
    effectiveFrom: date('effective_from').notNull(),
    effectiveTo: date('effective_to'),
    legalReference: text('legal_reference').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('tax_parameters_key_effective_uq').on(
      table.countryCode,
      table.parameterKey,
      table.effectiveFrom,
    ),
    index('tax_parameters_effective_idx').on(table.countryCode, table.effectiveFrom),
  ],
);

export const payrollParameters = pgTable(
  'payroll_parameters',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    countryCode: varchar('country_code', { length: 2 }).notNull().default('DO'),
    parameterKey: varchar('parameter_key', { length: 64 }).notNull(),
    numericValue: numeric('numeric_value', { precision: 18, scale: 4 }).notNull(),
    unit: varchar('unit', { length: 24 }).notNull(), // PERCENT | DOP | SMN_MULTIPLIER
    effectiveFrom: date('effective_from').notNull(),
    effectiveTo: date('effective_to'),
    legalReference: text('legal_reference').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payroll_parameters_key_effective_uq').on(
      table.countryCode,
      table.parameterKey,
      table.effectiveFrom,
    ),
    index('payroll_parameters_effective_idx').on(table.countryCode, table.effectiveFrom),
  ],
);
