import { randomUUID } from 'node:crypto';
import { applyInventoryMovement, Money } from '@rubro/core-domain';
import { and, eq, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  auditLogs, companies, inventoryLedger, inventoryLots, inventoryTransferLines,
  inventoryTransfers, items, stockBalances, warehouses,
} from './schema/index.js';

type Tx = Parameters<Parameters<RubroDatabase['transaction']>[0]>[0];
type Line = { itemId: string; quantity: string; lotCode?: string };
type Adjustment = Line & {
  companyId: string; warehouseId: string; movementType: 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT';
  reason: string; unitCost?: string; expirationDate?: string;
};
type Transfer = {
  companyId: string; fromWarehouseId: string; toWarehouseId: string; notes?: string; lines: Line[];
};
type Movement = Line & {
  companyId: string; warehouseId: string; referenceId: string; notes?: string;
  type: Adjustment['movementType'] | 'TRANSFER_IN' | 'TRANSFER_OUT';
  unitCost?: string; expirationDate?: string;
};

export class StockMovementError extends Error {}

async function lockCompany(tx: Tx, companyId: string) {
  const [company] = await tx.select({ id: companies.id }).from(companies)
    .where(and(eq(companies.id, companyId), eq(companies.isActive, true))).for('update');
  if (!company) throw new StockMovementError('Empresa no disponible.');
}

async function move(tx: Tx, input: Movement) {
  const { companyId, warehouseId, itemId, type, referenceId, notes } = input;
  const key = { companyId, warehouseId, itemId };
  const [location] = await tx.select({ id: warehouses.id }).from(warehouses).where(and(
    eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId), eq(warehouses.isActive, true),
  )).for('share');
  const [product] = await tx.select({ id: items.id }).from(items).where(and(
    eq(items.id, itemId), eq(items.companyId, companyId), eq(items.isActive, true), eq(items.itemType, 'PRODUCT'),
  )).for('share');
  if (!location || !product) throw new StockMovementError('Almacén o producto no disponible.');
  const [balance] = await tx.select().from(stockBalances).where(and(
    eq(stockBalances.companyId, companyId), eq(stockBalances.warehouseId, warehouseId),
    eq(stockBalances.itemId, itemId),
  )).for('update');
  const available = Money.from(balance?.quantityOnHand ?? '0').amount;
  let change;
  try {
    change = applyInventoryMovement({
      quantity: available, averageUnitCost: Money.from(balance?.averageUnitCost ?? '0'),
    }, { type, quantity: input.quantity, unitCost: input.unitCost ? Money.from(input.unitCost) : undefined });
  } catch (error) {
    throw new StockMovementError(error instanceof Error ? error.message : 'Movimiento inválido.');
  }
  const cost = change.unitCostApplied.toFixedInternal();
  const lots = await tx.select().from(inventoryLots).where(and(
    eq(inventoryLots.companyId, companyId), eq(inventoryLots.warehouseId, warehouseId),
    eq(inventoryLots.itemId, itemId),
  )).for('update');
  const lotCode = input.lotCode || undefined;
  const lot = lots.find(row => row.lotCode === lotCode);
  const expirationDate = lot?.expirationDate ?? input.expirationDate;
  if (lotCode) {
    if (lot?.expirationDate && input.expirationDate && lot.expirationDate !== input.expirationDate) {
      throw new StockMovementError('El lote tiene otra fecha de vencimiento.');
    }
    const before = Money.from(lot?.remainingQuantity ?? '0').amount;
    const after = before.plus(change.quantityDelta);
    if (after.isNegative()) throw new StockMovementError('Existencia insuficiente en el lote.');
    const unitCost = lot && change.quantityDelta.isPositive()
      ? before.times(lot.unitCost).plus(change.quantityDelta.times(cost)).div(after).toFixed(4)
      : lot?.unitCost ?? cost;
    const values = { expirationDate, remainingQuantity: after.toFixed(4), unitCost };
    if (lot) await tx.update(inventoryLots).set(values).where(eq(inventoryLots.id, lot.id));
    else await tx.insert(inventoryLots).values({ ...key, lotCode, ...values });
  } else if (change.quantityDelta.isNegative()) {
    const free = lots.reduce((total, row) => total.minus(row.remainingQuantity), available);
    if (free.lt(change.quantityDelta.abs())) throw new StockMovementError('Indica el lote de origen.');
  }
  const quantityOnHand = change.newQuantity.toFixed(4);
  const averageUnitCost = change.newAverageUnitCost.toFixedInternal();
  const values = { quantityOnHand, averageUnitCost, updatedAt: new Date() };
  if (balance) await tx.update(stockBalances).set(values).where(eq(stockBalances.id, balance.id));
  else await tx.insert(stockBalances).values({ ...key, ...values });
  const [entry] = await tx.insert(inventoryLedger).values({
    ...key, movementType: type, quantityDelta: change.quantityDelta.toFixed(4), unitCostApplied: cost,
    balanceQuantityAfter: quantityOnHand, averageUnitCostAfter: averageUnitCost,
    lotCode, referenceType: type.startsWith('TRANSFER') ? 'TRANSFER' : 'ADJUSTMENT', referenceId, notes,
  }).returning();
  return { entry: entry!, cost, expirationDate };
}

export function stockMovements(db: RubroDatabase) {
  return {
    adjust: (input: Adjustment) => db.transaction(async tx => {
      await lockCompany(tx, input.companyId);
      const { entry } = await move(tx, { ...input, type: input.movementType, referenceId: randomUUID(), notes: input.reason });
      return { ...entry, lotCode: entry.lotCode ?? undefined, notes: entry.notes ?? undefined, createdAt: entry.createdAt.toISOString() };
    }),
    transfer: (input: Transfer, actorUserId?: string) => db.transaction(async tx => {
      const { companyId, fromWarehouseId, toWarehouseId, notes } = input;
      await lockCompany(tx, companyId);
      if (fromWarehouseId.toLowerCase() === toWarehouseId.toLowerCase()) throw new StockMovementError('Selecciona dos almacenes distintos.');
      const [next] = await tx.select({
        n: sql<string>`coalesce(max(substring(${inventoryTransfers.transferNumber} from '^TRF-([0-9]+)$')::numeric),0)+1`,
      }).from(inventoryTransfers).where(eq(inventoryTransfers.companyId, companyId));
      const transferNumber = 'TRF-' + String(next!.n).padStart(6, '0');
      const [header] = await tx.insert(inventoryTransfers).values({
        companyId, transferNumber, fromWarehouseId, toWarehouseId, notes,
      }).returning();
      const id = header!.id;
      const lines = [];
      for (const line of input.lines) {
        const common = { ...line, companyId, referenceId: id, notes };
        const { cost, expirationDate } = await move(tx, { ...common, warehouseId: fromWarehouseId, type: 'TRANSFER_OUT' });
        await move(tx, { ...common, warehouseId: toWarehouseId, type: 'TRANSFER_IN', unitCost: cost, expirationDate });
        const row = { ...line, quantity: Money.from(line.quantity).amount.toFixed(4), unitCost: cost };
        await tx.insert(inventoryTransferLines).values({ ...row, transferId: id });
        lines.push(row);
      }
      await tx.insert(auditLogs).values({
        companyId, actorUserId, module: 'inventory', entityType: 'inventory_transfer', entityId: id,
        action: 'CREATE', metadata: { transferNumber, fromWarehouseId, toWarehouseId, lines: lines.length },
      });
      return { ...header!, notes, lines, createdAt: header!.createdAt.toISOString() };
    }),
  };
}
