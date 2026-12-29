import {
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { items } from './catalog.js';
import { inventoryMovementTypeEnum } from './enums.js';
import { companies, warehouses } from './identity.js';

export const inventoryLots = pgTable(
  'inventory_lots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    lotCode: varchar('lot_code', { length: 64 }).notNull(),
    expirationDate: date('expiration_date'),
    remainingQuantity: numeric('remaining_quantity', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('inventory_lots_wh_item_code_uq').on(
      table.warehouseId,
      table.itemId,
      table.lotCode,
    ),
    index('inventory_lots_expiry_idx').on(table.companyId, table.expirationDate),
  ],
);

export const stockBalances = pgTable(
  'stock_balances',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    quantityOnHand: numeric('quantity_on_hand', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    averageUnitCost: numeric('average_unit_cost', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    minStockLevel: numeric('min_stock_level', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('stock_balances_wh_item_uq').on(table.warehouseId, table.itemId),
    index('stock_balances_company_idx').on(table.companyId),
  ],
);

/**
 * Kárdex inmutable (append-only). Nunca se modifica ni borra una fila existente.
 */
export const inventoryLedger = pgTable(
  'inventory_ledger',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    movementType: inventoryMovementTypeEnum('movement_type').notNull(),
    quantityDelta: numeric('quantity_delta', { precision: 18, scale: 4 }).notNull(),
    unitCostApplied: numeric('unit_cost_applied', { precision: 18, scale: 4 }).notNull(),
    balanceQuantityAfter: numeric('balance_quantity_after', { precision: 18, scale: 4 }).notNull(),
    averageUnitCostAfter: numeric('average_unit_cost_after', {
      precision: 18,
      scale: 4,
    }).notNull(),
    lotCode: varchar('lot_code', { length: 64 }),
    referenceType: varchar('reference_type', { length: 48 }).notNull(),
    referenceId: varchar('reference_id', { length: 64 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('inventory_ledger_wh_item_idx').on(table.warehouseId, table.itemId, table.createdAt),
    index('inventory_ledger_ref_idx').on(table.referenceType, table.referenceId),
  ],
);

export const inventoryTransfers = pgTable(
  'inventory_transfers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    transferNumber: varchar('transfer_number', { length: 32 }).notNull(),
    fromWarehouseId: uuid('from_warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    toWarehouseId: uuid('to_warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('inventory_transfers_company_num_uq').on(table.companyId, table.transferNumber),
  ],
);

export const inventoryTransferLines = pgTable(
  'inventory_transfer_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => inventoryTransfers.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull(),
    lotCode: varchar('lot_code', { length: 64 }),
  },
  (table) => [index('inventory_transfer_lines_idx').on(table.transferId)],
);
