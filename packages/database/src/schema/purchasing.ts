import {
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { items } from './catalog.js';
import {
  currencyCodeEnum,
  goodsReceiptStatusEnum,
  purchaseOrderStatusEnum,
  supplierBillStatusEnum,
  taxCategoryEnum,
  threeWayMatchStatusEnum,
} from './enums.js';
import { companies, warehouses } from './identity.js';
import { suppliers } from './suppliers.js';

export const purchaseOrders = pgTable(
  'purchase_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    poNumber: varchar('po_number', { length: 32 }).notNull(),
    status: purchaseOrderStatusEnum('status').notNull().default('PENDING_APPROVAL'),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    expectedDate: date('expected_date'),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    taxTotal: numeric('tax_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    notes: text('notes'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('purchase_orders_company_num_uq').on(table.companyId, table.poNumber),
    index('purchase_orders_supplier_idx').on(table.supplierId),
  ],
);

export const purchaseOrderLines = pgTable(
  'purchase_order_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    purchaseOrderId: uuid('purchase_order_id')
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: 'cascade' }),
    lineNumber: integer('line_number').notNull(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    quantityOrdered: numeric('quantity_ordered', { precision: 18, scale: 4 }).notNull(),
    quantityReceived: numeric('quantity_received', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull(),
    taxCategory: taxCategoryEnum('tax_category').notNull().default('STANDARD'),
    taxAmount: numeric('tax_amount', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    lineTotal: numeric('line_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
  },
  (table) => [index('purchase_order_lines_po_idx').on(table.purchaseOrderId)],
);

export const goodsReceipts = pgTable(
  'goods_receipts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    purchaseOrderId: uuid('purchase_order_id')
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    receiptNumber: varchar('receipt_number', { length: 32 }).notNull(),
    status: goodsReceiptStatusEnum('status').notNull().default('POSTED'),
    notes: text('notes'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('goods_receipts_company_num_uq').on(table.companyId, table.receiptNumber)],
);

export const goodsReceiptLines = pgTable(
  'goods_receipt_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => goodsReceipts.id, { onDelete: 'cascade' }),
    poLineNumber: integer('po_line_number').notNull(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    quantityReceived: numeric('quantity_received', { precision: 18, scale: 4 }).notNull(),
    unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull(),
    lotCode: varchar('lot_code', { length: 64 }),
    expirationDate: date('expiration_date'),
  },
  (table) => [index('goods_receipt_lines_receipt_idx').on(table.receiptId)],
);

export const supplierBills = pgTable(
  'supplier_bills',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    purchaseOrderId: uuid('purchase_order_id').references(() => purchaseOrders.id, {
      onDelete: 'set null',
    }),
    vendorFiscalSequence: varchar('vendor_fiscal_sequence', { length: 20 }),
    status: supplierBillStatusEnum('status').notNull().default('PENDING_MATCH'),
    matchStatus: threeWayMatchStatusEnum('match_status'),
    matchIssues: jsonb('match_issues').$type<string[]>().notNull().default([]),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull(),
    taxTotal: numeric('tax_total', { precision: 18, scale: 4 }).notNull(),
    itbisRetained: numeric('itbis_retained', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    isrRetained: numeric('isr_retained', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull(),
    netPayable: numeric('net_payable', { precision: 18, scale: 4 }).notNull(),
    issueDate: timestamp('issue_date', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('supplier_bills_company_supplier_idx').on(table.companyId, table.supplierId)],
);

export const supplierBillLines = pgTable(
  'supplier_bill_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    billId: uuid('bill_id')
      .notNull()
      .references(() => supplierBills.id, { onDelete: 'cascade' }),
    poLineNumber: integer('po_line_number'),
    itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 160 }).notNull(),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
    taxCategory: taxCategoryEnum('tax_category').notNull().default('STANDARD'),
    taxAmount: numeric('tax_amount', { precision: 18, scale: 4 }).notNull(),
    lineTotal: numeric('line_total', { precision: 18, scale: 4 }).notNull(),
  },
  (table) => [index('supplier_bill_lines_bill_idx').on(table.billId)],
);
