import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  goodsReceiptLines,
  goodsReceipts,
  inventoryLedger,
  inventoryLots,
  inventoryTransferLines,
  inventoryTransfers,
  purchaseOrderLines,
  purchaseOrders,
  stockBalances,
  supplierBillLines,
  supplierBills,
  suppliers,
} from '../src/index.js';

describe('@rubro/database Phase 2 schemas', () => {
  it('defines inventory, suppliers, and purchasing tables', () => {
    expect(getTableConfig(inventoryLots).name).toBe('inventory_lots');
    expect(getTableConfig(stockBalances).name).toBe('stock_balances');
    expect(getTableConfig(inventoryLedger).name).toBe('inventory_ledger');
    expect(getTableConfig(inventoryTransfers).name).toBe('inventory_transfers');
    expect(getTableConfig(inventoryTransferLines).name).toBe('inventory_transfer_lines');
    expect(getTableConfig(suppliers).name).toBe('suppliers');
    expect(getTableConfig(purchaseOrders).name).toBe('purchase_orders');
    expect(getTableConfig(purchaseOrderLines).name).toBe('purchase_order_lines');
    expect(getTableConfig(goodsReceipts).name).toBe('goods_receipts');
    expect(getTableConfig(goodsReceiptLines).name).toBe('goods_receipt_lines');
    expect(getTableConfig(supplierBills).name).toBe('supplier_bills');
    expect(getTableConfig(supplierBillLines).name).toBe('supplier_bill_lines');
  });

  it('uses NUMERIC(18,4) on stock, cost, and retention columns', () => {
    const avgCost = getTableConfig(stockBalances).columns.find(
      (c) => c.name === 'average_unit_cost',
    );
    expect(avgCost?.getSQLType()).toBe('numeric(18, 4)');

    const qtyDelta = getTableConfig(inventoryLedger).columns.find(
      (c) => c.name === 'quantity_delta',
    );
    expect(qtyDelta?.getSQLType()).toBe('numeric(18, 4)');

    const netPayable = getTableConfig(supplierBills).columns.find((c) => c.name === 'net_payable');
    expect(netPayable?.getSQLType()).toBe('numeric(18, 4)');
  });
});
