import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { applyInventoryMovement, Money, type InventoryMovementType } from '@rubro/core-domain';
import {
  createWarehouseSchema,
  setMinStockSchema,
  stockAdjustmentSchema,
  stockTransferSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import {
  Phase2StoreService,
  type InventoryLedgerRecord,
  type InventoryTransferRecord,
  type StockBalanceRecord,
  type WarehouseRecord,
} from '../store/phase2-store.service';

@Injectable()
export class InventoryService {
  constructor(@Inject(Phase2StoreService) private readonly store: Phase2StoreService) {}

  createWarehouse(payload: unknown): WarehouseRecord {
    const parsed = createWarehouseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de almacén inválidos', issues: parsed.error.issues });
    }

    const data = parsed.data;
    for (const existing of this.store.warehouses.values()) {
      if (existing.companyId === data.companyId && existing.code === data.code) {
        throw new ConflictException(`Ya existe un almacén con el código ${data.code}.`);
      }
    }

    const record: WarehouseRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      branchId: data.branchId,
      code: data.code,
      name: data.name,
      isDefault: data.isDefault,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    this.store.warehouses.set(record.id, record);
    return record;
  }

  listWarehouses(companyId?: string): WarehouseRecord[] {
    const all = Array.from(this.store.warehouses.values());
    return companyId ? all.filter((w) => w.companyId === companyId) : all;
  }

  getWarehouseById(id: string): WarehouseRecord {
    const wh = this.store.warehouses.get(id);
    if (!wh) {
      throw new NotFoundException(`Almacén ${id} no encontrado.`);
    }
    return wh;
  }

  setMinStock(payload: unknown): StockBalanceRecord {
    const parsed = setMinStockSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Stock mínimo inválido', issues: parsed.error.issues });
    }

    const data = parsed.data;
    this.getWarehouseById(data.warehouseId);
    const current = this.getOrInitBalance(data.companyId, data.warehouseId, data.itemId);
    current.minStockLevel = new Decimal(data.minStockLevel).toFixed(4);
    current.updatedAt = new Date().toISOString();
    return current;
  }

  listBalances(filters: { companyId?: string; warehouseId?: string; itemId?: string } = {}) {
    return Array.from(this.store.stockBalances.values())
      .filter((b) => {
        if (filters.companyId && b.companyId !== filters.companyId) return false;
        if (filters.warehouseId && b.warehouseId !== filters.warehouseId) return false;
        if (filters.itemId && b.itemId !== filters.itemId) return false;
        return true;
      })
      .map((b) => ({
        ...b,
        belowMinimum:
          new Decimal(b.minStockLevel).greaterThan(0) &&
          new Decimal(b.quantityOnHand).lessThanOrEqualTo(new Decimal(b.minStockLevel)),
      }));
  }

  getLowStockAlerts(companyId?: string) {
    return this.listBalances({ companyId }).filter((b) => b.belowMinimum);
  }

  getKardex(filters: { warehouseId?: string; itemId?: string } = {}): InventoryLedgerRecord[] {
    return this.store.ledger.filter((entry) => {
      if (filters.warehouseId && entry.warehouseId !== filters.warehouseId) return false;
      if (filters.itemId && entry.itemId !== filters.itemId) return false;
      return true;
    });
  }

  adjustStock(payload: unknown): InventoryLedgerRecord {
    const parsed = stockAdjustmentSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Ajuste de inventario inválido', issues: parsed.error.issues });
    }

    const data = parsed.data;
    this.getWarehouseById(data.warehouseId);
    return this.applyMovement({
      companyId: data.companyId,
      warehouseId: data.warehouseId,
      itemId: data.itemId,
      movementType: data.movementType,
      quantity: data.quantity,
      unitCost: data.unitCost,
      lotCode: data.lotCode,
      expirationDate: data.expirationDate,
      referenceType: 'ADJUSTMENT',
      referenceId: randomUUID(),
      notes: data.reason,
    });
  }

  transferStock(payload: unknown): InventoryTransferRecord {
    const parsed = stockTransferSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Transferencia inválida', issues: parsed.error.issues });
    }

    const data = parsed.data;
    this.getWarehouseById(data.fromWarehouseId);
    this.getWarehouseById(data.toWarehouseId);

    const transferId = randomUUID();
    const transferLines: InventoryTransferRecord['lines'] = [];

    for (const line of data.lines) {
      const sourceBalance = this.getOrInitBalance(data.companyId, data.fromWarehouseId, line.itemId);
      const outEntry = this.applyMovement({
        companyId: data.companyId,
        warehouseId: data.fromWarehouseId,
        itemId: line.itemId,
        movementType: 'TRANSFER_OUT',
        quantity: line.quantity,
        lotCode: line.lotCode,
        referenceType: 'TRANSFER',
        referenceId: transferId,
        notes: data.notes ?? `Transferencia hacia ${data.toWarehouseId}`,
      });

      this.applyMovement({
        companyId: data.companyId,
        warehouseId: data.toWarehouseId,
        itemId: line.itemId,
        movementType: 'TRANSFER_IN',
        quantity: line.quantity,
        unitCost: outEntry.unitCostApplied || sourceBalance.averageUnitCost,
        lotCode: line.lotCode,
        referenceType: 'TRANSFER',
        referenceId: transferId,
        notes: data.notes ?? `Transferencia desde ${data.fromWarehouseId}`,
      });

      transferLines.push({
        itemId: line.itemId,
        quantity: new Decimal(line.quantity).toFixed(4),
        unitCost: outEntry.unitCostApplied,
        lotCode: line.lotCode,
      });
    }

    const record: InventoryTransferRecord = {
      id: transferId,
      companyId: data.companyId,
      transferNumber: this.store.nextTransferNumber(),
      fromWarehouseId: data.fromWarehouseId,
      toWarehouseId: data.toWarehouseId,
      notes: data.notes,
      lines: transferLines,
      createdAt: new Date().toISOString(),
    };

    this.store.transfers.set(record.id, record);
    return record;
  }

  recordPurchaseReceiptMovement(params: {
    companyId: string;
    warehouseId: string;
    itemId: string;
    quantity: string;
    unitCost: string;
    receiptId: string;
    lotCode?: string;
    expirationDate?: string;
    notes?: string;
  }): InventoryLedgerRecord {
    return this.applyMovement({
      companyId: params.companyId,
      warehouseId: params.warehouseId,
      itemId: params.itemId,
      movementType: 'PURCHASE_RECEIPT',
      quantity: params.quantity,
      unitCost: params.unitCost,
      lotCode: params.lotCode,
      expirationDate: params.expirationDate,
      referenceType: 'GOODS_RECEIPT',
      referenceId: params.receiptId,
      notes: params.notes,
    });
  }

  private applyMovement(params: {
    companyId: string;
    warehouseId: string;
    itemId: string;
    movementType: InventoryMovementType;
    quantity: string;
    unitCost?: string;
    lotCode?: string;
    expirationDate?: string;
    referenceType: string;
    referenceId: string;
    notes?: string;
  }): InventoryLedgerRecord {
    const balance = this.getOrInitBalance(params.companyId, params.warehouseId, params.itemId);

    let result;
    try {
      result = applyInventoryMovement(
        {
          quantity: new Decimal(balance.quantityOnHand),
          averageUnitCost: Money.from(balance.averageUnitCost, 'DOP'),
        },
        {
          type: params.movementType,
          quantity: params.quantity,
          ...(params.unitCost !== undefined
            ? { unitCost: Money.from(params.unitCost, 'DOP') }
            : {}),
        },
      );
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Error en movimiento de inventario.');
    }

    balance.quantityOnHand = result.newQuantity.toFixed(4);
    balance.averageUnitCost = result.newAverageUnitCost.toFixedInternal();
    balance.updatedAt = new Date().toISOString();

    if (params.lotCode && result.quantityDelta.greaterThan(0)) {
      const key = this.store.lotKey(params.warehouseId, params.itemId, params.lotCode);
      const existingLot = this.store.lots.get(key);
      if (existingLot) {
        existingLot.remainingQuantity = new Decimal(existingLot.remainingQuantity)
          .plus(result.quantityDelta)
          .toFixed(4);
      } else {
        this.store.lots.set(key, {
          id: randomUUID(),
          companyId: params.companyId,
          warehouseId: params.warehouseId,
          itemId: params.itemId,
          lotCode: params.lotCode,
          expirationDate: params.expirationDate,
          remainingQuantity: result.quantityDelta.toFixed(4),
          unitCost: result.unitCostApplied.toFixedInternal(),
          createdAt: new Date().toISOString(),
        });
      }
    }

    const entry: InventoryLedgerRecord = {
      id: randomUUID(),
      companyId: params.companyId,
      warehouseId: params.warehouseId,
      itemId: params.itemId,
      movementType: params.movementType,
      quantityDelta: result.quantityDelta.toFixed(4),
      unitCostApplied: result.unitCostApplied.toFixedInternal(),
      balanceQuantityAfter: result.newQuantity.toFixed(4),
      averageUnitCostAfter: result.newAverageUnitCost.toFixedInternal(),
      lotCode: params.lotCode,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      notes: params.notes,
      createdAt: new Date().toISOString(),
    };

    this.store.ledger.push(entry);
    return entry;
  }

  private getOrInitBalance(
    companyId: string,
    warehouseId: string,
    itemId: string,
  ): StockBalanceRecord {
    const key = this.store.balanceKey(warehouseId, itemId);
    let balance = this.store.stockBalances.get(key);
    if (!balance) {
      balance = {
        companyId,
        warehouseId,
        itemId,
        quantityOnHand: '0.0000',
        averageUnitCost: '0.0000',
        minStockLevel: '0.0000',
        updatedAt: new Date().toISOString(),
      };
      this.store.stockBalances.set(key, balance);
    }
    return balance;
  }
}
