import { invoices } from './sales.js';
import { sql } from 'drizzle-orm';
import { users } from './auth.js';
import {
  boolean,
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
import {
  accountCategoryEnum,
  cashRegisterSessionStatusEnum,
  journalSourceTypeEnum,
  normalBalanceEnum,
} from './enums.js';
import { customers } from './customers.js';
import { companies } from './identity.js';

export const chartOfAccounts = pgTable(
  'chart_of_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 20 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    category: accountCategoryEnum('category').notNull(),
    normalBalance: normalBalanceEnum('normal_balance').notNull(),
    isSystem: boolean('is_system').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('chart_of_accounts_company_code_uq').on(table.companyId, table.code)],
);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    entryNumber: varchar('entry_number', { length: 32 }).notNull(),
    entryDate: date('entry_date').notNull(),
    sourceType: journalSourceTypeEnum('source_type').notNull().default('MANUAL'),
    referenceId: varchar('reference_id', { length: 64 }),
    description: varchar('description', { length: 240 }).notNull(),
    totalDebit: numeric('total_debit', { precision: 18, scale: 4 }).notNull(),
    totalCredit: numeric('total_credit', { precision: 18, scale: 4 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('journal_entries_company_num_uq').on(table.companyId, table.entryNumber),
    index('journal_entries_company_date_idx').on(table.companyId, table.entryDate),
  ],
);

export const journalEntryLines = pgTable(
  'journal_entry_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    journalEntryId: uuid('journal_entry_id')
      .notNull()
      .references(() => journalEntries.id, { onDelete: 'cascade' }),
    accountCode: varchar('account_code', { length: 20 }).notNull(),
    description: varchar('description', { length: 240 }),
    debit: numeric('debit', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    credit: numeric('credit', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  },
  (table) => [index('journal_entry_lines_entry_idx').on(table.journalEntryId)],
);

export const posCashSessions = pgTable(
  'pos_cash_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    registerCode: varchar('register_code', { length: 32 }).notNull(),
    cashierUserId: text('cashier_user_id').references(() => users.id, { onDelete: 'restrict' }),
    cashierName: varchar('cashier_name', { length: 100 }).notNull(),
    status: cashRegisterSessionStatusEnum('status').notNull().default('OPEN'),
    openingCashDop: numeric('opening_cash_dop', { precision: 18, scale: 4 }).notNull(),
    cashSalesDop: numeric('cash_sales_dop', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    expectedCashDop: numeric('expected_cash_dop', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    countedCashDop: numeric('counted_cash_dop', { precision: 18, scale: 4 }),
    differenceDop: numeric('difference_dop', { precision: 18, scale: 4 }),
    notes: text('notes'),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (table) => [
    index('pos_cash_sessions_company_idx').on(table.companyId),
    uniqueIndex('pos_one_open_register').on(table.companyId, sql`upper(trim(${table.registerCode}))`)
      .where(sql`${table.status} = 'OPEN'`),
  ],
);

export const posReceipts = pgTable(
  'pos_receipts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => posCashSessions.id, { onDelete: 'restrict' }),
    journalEntryId: uuid('journal_entry_id').references(() => journalEntries.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: varchar('customer_name', { length: 160 }),
    customerTaxId: varchar('customer_tax_id', { length: 20 }),
    discountTotal: numeric('discount_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    discountReason: text('discount_reason'),
    discountAuthorizedBy: text('discount_authorized_by').references(() => users.id, { onDelete: 'set null' }),
    discountAuthorizedByName: varchar('discount_authorized_by_name', { length: 120 }),
    requestKey: varchar('request_key', { length: 128 }),
    requestHash: varchar('request_hash', { length: 64 }),
    invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'restrict' }),
    fiscalNumber: varchar('fiscal_number', { length: 13 }),
    receiptNumber: varchar('receipt_number', { length: 32 }).notNull(),
    paymentMethod: varchar('payment_method', { length: 20 }).notNull(),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull(),
    taxTotal: numeric('tax_total', { precision: 18, scale: 4 }).notNull(),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull(),
    amountTendered: numeric('amount_tendered', { precision: 18, scale: 4 }).notNull(),
    changeAmount: numeric('change_amount', { precision: 18, scale: 4 }).notNull(),
    itemsJson: jsonb('items_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    paymentsJson: jsonb('payments_json').$type<Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }>>().notNull().default([]),
    ticket58mm: text('ticket_58mm').notNull(),
    ticket80mm: text('ticket_80mm').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('pos_receipts_invoice_uq').on(table.invoiceId),
    uniqueIndex('pos_receipts_company_num_uq').on(table.companyId, table.receiptNumber),
    uniqueIndex('pos_receipts_request_uq').on(table.companyId, table.requestKey),
    index('pos_receipts_company_customer_idx').on(table.companyId, table.customerId),
  ],
);

export type HeldLine = {
  itemId: string;
  quantity: number;
  name: string;
  unitPrice: string;
  taxCategory: string;
  priceIncludesTax: boolean;
  discount?: string;
};

export const posHeldCarts = pgTable('pos_held_carts', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  cashierId: text('cashier_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sessionId: uuid('session_id').notNull().references(() => posCashSessions.id),
  label: varchar('label', { length: 80 }).notNull(),
  warehouseId: uuid('warehouse_id'),
  customerId: uuid('customer_id'),
  discountReason: text('discount_reason'),
  lines: jsonb('lines').$type<HeldLine[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('pos_held_owner_idx').on(table.companyId, table.cashierId, table.createdAt)]);

export type PosReturnLine = {
  lineIndex: number;
  itemId?: string;
  sku?: string;
  name: string;
  quantity: number;
  subtotal: string;
  taxTotal: string;
  discount: string;
  grandTotal: string;
};

export const posReturns = pgTable(
  'pos_returns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => posReceipts.id, { onDelete: 'restrict' }),
    receiptNumber: varchar('receipt_number', { length: 32 }).notNull(),
    returnNumber: varchar('return_number', { length: 32 }).notNull(),
    returnType: varchar('return_type', { length: 16 }).notNull(),
    reason: text('reason').notNull(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => posCashSessions.id, { onDelete: 'restrict' }),
    refundSessionId: uuid('refund_session_id').references(() => posCashSessions.id, {
      onDelete: 'restrict',
    }),
    authorizedBy: text('authorized_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    authorizedByName: varchar('authorized_by_name', { length: 120 }).notNull(),
    journalEntryId: uuid('journal_entry_id').references(() => journalEntries.id, {
      onDelete: 'restrict',
    }),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull(),
    taxTotal: numeric('tax_total', { precision: 18, scale: 4 }).notNull(),
    discountTotal: numeric('discount_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull(),
    refundMethod: varchar('refund_method', { length: 20 }).notNull(),
    refundPaymentsJson: jsonb('refund_payments_json')
      .$type<Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }>>()
      .notNull()
      .default([]),
    linesJson: jsonb('lines_json').$type<PosReturnLine[]>().notNull().default([]),
    costReversed: numeric('cost_reversed', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    requestKey: varchar('request_key', { length: 128 }),
    requestHash: varchar('request_hash', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('pos_returns_company_num_uq').on(table.companyId, table.returnNumber),
    uniqueIndex('pos_returns_request_uq').on(table.companyId, table.requestKey),
    index('pos_returns_company_receipt_idx').on(table.companyId, table.receiptId),
  ],
);
