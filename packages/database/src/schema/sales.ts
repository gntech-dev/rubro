import {
  date,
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
import { items } from './catalog.js';
import { customers } from './customers.js';
import {
  currencyCodeEnum,
  fiscalDocumentTypeEnum,
  invoiceStatusEnum,
  itemTypeEnum,
  quoteStatusEnum,
  taxCategoryEnum,
} from './enums.js';
import { companies } from './identity.js';

export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    quoteNumber: varchar('quote_number', { length: 32 }).notNull(),
    status: quoteStatusEnum('status').notNull().default('DRAFT'),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    validUntil: date('valid_until'),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    discountTotal: numeric('discount_total', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    taxTotal: numeric('tax_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    notes: text('notes'),
    convertedInvoiceId: uuid('converted_invoice_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('quotes_company_number_uq').on(table.companyId, table.quoteNumber)],
);

export const quoteLines = pgTable(
  'quote_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    lineNumber: integer('line_number').notNull(),
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    itemType: itemTypeEnum('item_type').notNull().default('PRODUCT'),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
    discountRatePercent: numeric('discount_rate_percent', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    taxCategory: taxCategoryEnum('tax_category').notNull().default('STANDARD'),
    taxAmount: numeric('tax_amount', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    lineTotal: numeric('line_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  },
  (table) => [index('quote_lines_quote_idx').on(table.quoteId)],
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'restrict' }),
    documentType: fiscalDocumentTypeEnum('document_type').notNull().default('E32'),
    emitterTaxId: varchar('emitter_tax_id', { length: 20 }),
    emitterName: varchar('emitter_name', { length: 160 }),
    eNcf: varchar('e_ncf', { length: 13 }).notNull(),
    status: invoiceStatusEnum('status').notNull().default('ISSUED_PENDING_DGII'),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 4 })
      .notNull()
      .default('1.0000'),
    paymentType: varchar('payment_type', { length: 4 }).notNull().default('1'),
    referenceInvoiceId: uuid('reference_invoice_id'),
    modificationCode: varchar('modification_code', { length: 4 }),
    modificationReason: text('modification_reason'),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull(),
    discountTotal: numeric('discount_total', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    taxTotal: numeric('tax_total', { precision: 18, scale: 4 }).notNull(),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull(),
    securityCode: varchar('security_code', { length: 12 }),
    qrUrl: text('qr_url'),
    issueDate: timestamp('issue_date', { withTimezone: true }).notNull().defaultNow(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('invoices_company_encf_uq').on(table.companyId, table.eNcf),
    index('invoices_company_issue_idx').on(table.companyId, table.issueDate),
  ],
);

export const invoiceLines = pgTable(
  'invoice_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    lineNumber: integer('line_number').notNull(),
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    itemType: itemTypeEnum('item_type').notNull().default('PRODUCT'),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
    discountRatePercent: numeric('discount_rate_percent', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    taxCategory: taxCategoryEnum('tax_category').notNull().default('STANDARD'),
    taxableAmount: numeric('taxable_amount', { precision: 18, scale: 4 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 18, scale: 4 }).notNull(),
    lineTotal: numeric('line_total', { precision: 18, scale: 4 }).notNull(),
  },
  (table) => [index('invoice_lines_invoice_idx').on(table.invoiceId)],
);
