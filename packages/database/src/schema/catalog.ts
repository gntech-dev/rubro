import {
  boolean,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { itemTypeEnum, taxCategoryEnum } from './enums.js';
import { companies } from './identity.js';

export const items = pgTable(
  'items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    sku: varchar('sku', { length: 64 }).notNull(),
    barcode: varchar('barcode', { length: 64 }),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 80 }),
    imageUrl: text('image_url'),
    itemType: itemTypeEnum('item_type').notNull().default('PRODUCT'),
    unitOfMeasure: varchar('unit_of_measure', { length: 24 }).notNull().default('UND'),
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
    referenceCost: numeric('reference_cost', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    taxCategory: taxCategoryEnum('tax_category').notNull().default('STANDARD'),
    priceIncludesTax: boolean('price_includes_tax').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('items_company_sku_uq').on(table.companyId, table.sku),
    index('items_company_name_idx').on(table.companyId, table.name),
    index('items_company_category_idx').on(table.companyId, table.category),
  ],
);
