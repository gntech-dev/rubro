import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  inventoryLedger, inventoryLots, stockBalances,
  auditLogs, companies, goodsReceiptLines, goodsReceipts, items,
  purchaseOrderLines as lines, purchaseOrders as orders, suppliers, warehouses,
} from './schema/index.js';

type Order = typeof orders.$inferSelect;
type Line = typeof lines.$inferSelect;
type Receipt = Omit<typeof goodsReceipts.$inferInsert, 'receivedAt'> & {
  id: string;
  lines: Omit<typeof goodsReceiptLines.$inferInsert, 'receiptId'>[];
};

export function purchaseOrderRepository(db: RubroDatabase) {
  return {
    async list(companyId: string, id?: string) {
      return db.transaction(async tx => {
        const rows = await tx.select().from(orders)
          .where(and(eq(orders.companyId, companyId), id ? eq(orders.id, id) : undefined))
          .orderBy(desc(orders.createdAt));
        if (!rows.length) return [];
        const details = await tx.select().from(lines)
          .where(inArray(lines.purchaseOrderId, rows.map(row => row.id))).orderBy(lines.lineNumber);
        const grouped = new Map<string, Line[]>();
        for (const line of details) {
          const group = grouped.get(line.purchaseOrderId) ?? [];
          group.push(line);
          grouped.set(line.purchaseOrderId, group);
        }
        return rows.map(row => ({ ...row, lines: grouped.get(row.id) ?? [] }));
      }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
    },

    async create(
      order: Omit<typeof orders.$inferInsert, 'poNumber'> & { id: string },
      details: Omit<typeof lines.$inferInsert, 'purchaseOrderId'>[],
      actorUserId?: string,
    ) {
      const { companyId, id } = order;
      return db.transaction(async tx => {
        // Serialize numbering per company, including the first order after a restart.
        await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for('update');
        const [supplier] = await tx.select({ id: suppliers.id }).from(suppliers)
          .where(and(eq(suppliers.id, order.supplierId), eq(suppliers.companyId, companyId)));
        const [warehouse] = await tx.select({ id: warehouses.id }).from(warehouses)
          .where(and(eq(warehouses.id, order.warehouseId), eq(warehouses.companyId, companyId)));
        const ids = [...new Set(details.map(line => line.itemId))];
        const catalog = await tx.select({ id: items.id }).from(items)
          .where(and(eq(items.companyId, companyId), inArray(items.id, ids)));
        if (!supplier || !warehouse || catalog.length !== ids.length) return null;

        const [next] = await tx.select({
          number: sql<string>`coalesce(max(substring(${orders.poNumber} from '^OC-([0-9]+)$')::numeric), 0) + 1`,
        }).from(orders).where(eq(orders.companyId, companyId));
        const poNumber = 'OC-' + String(next!.number).padStart(6, '0');
        await tx.insert(orders).values({ ...order, poNumber, updatedAt: new Date() });
        await tx.insert(lines).values(details.map(line => ({ ...line, purchaseOrderId: id })));
        await tx.insert(auditLogs).values({
          companyId, actorUserId, module: 'purchasing', entityType: 'purchase_order',
          entityId: id, action: 'CREATE', metadata: { poNumber, status: order.status },
        });
        return poNumber;
      });
    },

    async transition(
      order: Pick<Order, 'companyId' | 'id' | 'status'>, previous: Order['status'],
      updatedAt: Date, actorUserId?: string, receipt?: Receipt,
    ) {
      const { companyId, id, status } = order;
      return db.transaction(async tx => {
        const [changed] = await tx.update(orders).set({
          status, updatedAt: new Date(Math.max(Date.now(), updatedAt.getTime() + 1)),
          approvedAt: status === 'APPROVED' ? new Date() : undefined,
        }).where(and(eq(orders.id, id), eq(orders.companyId, companyId),
          eq(orders.status, previous), eq(orders.updatedAt, updatedAt))).returning();
        if (!changed) return null;
        let receiptNumber: string | undefined;
        if (receipt) {
          const { lines: received, ...header } = receipt;
          receiptNumber = 'REC-' + receipt.id.replaceAll('-', '').slice(0, 24);
          await tx.insert(goodsReceipts).values({ ...header, receiptNumber });
          await tx.insert(goodsReceiptLines).values(received.map(line => ({ ...line, receiptId: receipt.id })));
          // Acquire balance locks in the same item order across concurrent receipts.
          for (const line of [...received].sort((a, b) => a.itemId.localeCompare(b.itemId))) {
            const { itemId, quantityReceived: qty, unitCost, lotCode, expirationDate } = line;
            const { warehouseId } = receipt;
            const key = { companyId, warehouseId, itemId };
            const [balance] = await tx.insert(stockBalances).values({
              ...key, quantityOnHand: qty, averageUnitCost: unitCost,
            }).onConflictDoUpdate({
              target: [stockBalances.warehouseId, stockBalances.itemId],
              set: {
                quantityOnHand: sql`${stockBalances.quantityOnHand} + excluded.quantity_on_hand`,
                averageUnitCost: sql`(
                  ${stockBalances.quantityOnHand} * ${stockBalances.averageUnitCost}
                  + excluded.quantity_on_hand * excluded.average_unit_cost
                ) / (${stockBalances.quantityOnHand} + excluded.quantity_on_hand)`,
                updatedAt: new Date(),
              },
            }).returning();
            if (!balance) throw new Error('No se pudo actualizar la existencia.');
            if (lotCode) {
              await tx.insert(inventoryLots).values({
                ...key, lotCode, expirationDate, remainingQuantity: qty, unitCost,
              }).onConflictDoUpdate({
                target: [inventoryLots.warehouseId, inventoryLots.itemId, inventoryLots.lotCode],
                set: {
                  remainingQuantity: sql`${inventoryLots.remainingQuantity} + excluded.remaining_quantity`,
                  unitCost: sql`(${inventoryLots.remainingQuantity} * ${inventoryLots.unitCost}
                    + excluded.remaining_quantity * excluded.unit_cost)
                    / (${inventoryLots.remainingQuantity} + excluded.remaining_quantity)`,
                },
              });
            }
            await tx.insert(inventoryLedger).values({
              ...key, movementType: 'PURCHASE_RECEIPT', quantityDelta: qty, unitCostApplied: unitCost,
              balanceQuantityAfter: balance.quantityOnHand, averageUnitCostAfter: balance.averageUnitCost,
              lotCode, referenceType: 'GOODS_RECEIPT', referenceId: receipt.id, notes: receipt.notes,
            });
            await tx.update(lines).set({
              quantityReceived: sql`${lines.quantityReceived} + ${line.quantityReceived}`,
            }).where(and(eq(lines.purchaseOrderId, id), eq(lines.lineNumber, line.poLineNumber)));
          }
        }
        await tx.insert(auditLogs).values({
          companyId, actorUserId, module: 'purchasing', entityType: 'purchase_order',
          entityId: id, action: receipt ? 'UPDATE' : 'APPROVE',
          metadata: { previous, status, receiptNumber },
        });
        return { ...changed, receiptNumber };
      });
    },
  };
}
