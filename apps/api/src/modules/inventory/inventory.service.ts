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
import { DatabaseService } from '../database/database.service';
import {
  Phase2StoreService,
  type InventoryLedgerRecord,
  type InventoryTransferRecord,
  type StockBalanceRecord,
  type WarehouseRecord,
} from '../store/phase2-store.service';

@Injectable()
export class InventoryService {
  constructor(
    @Inject(Phase2StoreService) private readonly store: Phase2StoreService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async createWarehouse(payload: unknown): Promise<WarehouseRecord> {
    const parsed = createWarehouseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de almacén inválidos', issues: parsed.error.issues });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const dup = await repos.warehouses.findByCode(companyId, data.code);
      if (dup) {
        throw new ConflictException(`Ya existe un almacén con el código ${data.code}.`);
      }
      const isUuid =
        typeof data.branchId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.branchId);
      const branchId = this.database.scope.getStore()?.branchId ?? (isUuid
        ? data.branchId!
        : (await repos.branches.ensureDefault(companyId)).id);
      const row = await repos.warehouses.create({
        companyId,
        branchId,
        code: data.code,
        name: data.name,
        isDefault: data.isDefault,
        isActive: true,
      });
      const record: WarehouseRecord = {
        id: row.id,
        companyId: row.companyId,
        branchId: row.branchId ?? undefined,
        code: row.code,
        name: row.name,
        isDefault: row.isDefault,
        isActive: row.isActive,
        createdAt: row.createdAt.toISOString(),
      };
      this.store.warehouses.set(record.id, record);
      return record;
    }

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

  async listWarehouses(companyId?: string): Promise<WarehouseRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const branchId = this.database.scope.getStore()?.branchId;
      const rows = (await repos.warehouses.listByCompany(resolvedCompanyId))
        .filter(row => !branchId || row.branchId === branchId);
      return rows.map((row) => {
        const mapped: WarehouseRecord = {
          id: row.id,
          companyId: row.companyId,
          branchId: row.branchId ?? undefined,
          code: row.code,
          name: row.name,
          isDefault: row.isDefault,
          isActive: row.isActive,
          createdAt: row.createdAt.toISOString(),
        };
        this.store.warehouses.set(mapped.id, mapped);
        return mapped;
      });
    }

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

  async setMinStock(payload: unknown): Promise<StockBalanceRecord> {
    const parsed = setMinStockSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Stock mínimo inválido', issues: parsed.error.issues });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const existingWh = await repos.warehouses.findById(data.warehouseId);
      if (!existingWh) {
        throw new NotFoundException(`Almacén ${data.warehouseId} no encontrado.`);
      }
      const existingBal = await repos.stockBalances.find(data.warehouseId, data.itemId);
      const row = await repos.stockBalances.upsert({
        companyId,
        warehouseId: data.warehouseId,
        itemId: data.itemId,
        quantityOnHand: existingBal?.quantityOnHand ?? '0.0000',
        averageUnitCost: existingBal?.averageUnitCost ?? '0.0000',
        minStockLevel: new Decimal(data.minStockLevel).toFixed(4),
      });
      const record: StockBalanceRecord = {
        companyId: row.companyId,
        warehouseId: row.warehouseId,
        itemId: row.itemId,
        quantityOnHand: new Decimal(row.quantityOnHand).toFixed(4),
        averageUnitCost: new Decimal(row.averageUnitCost).toFixed(4),
        minStockLevel: new Decimal(row.minStockLevel).toFixed(4),
        updatedAt: row.updatedAt.toISOString(),
      };
      this.store.stockBalances.set(this.store.balanceKey(row.warehouseId, row.itemId), record);
      return record;
    }

    this.getWarehouseById(data.warehouseId);
    const current = this.getOrInitBalance(data.companyId, data.warehouseId, data.itemId);
    current.minStockLevel = new Decimal(data.minStockLevel).toFixed(4);
    current.updatedAt = new Date().toISOString();
    return current;
  }

  async listBalances(filters: { companyId?: string; warehouseId?: string; itemId?: string } = {}) {
    const repos = this.database.repositories;
    let source: StockBalanceRecord[];
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(filters.companyId);
      const rows = await repos.stockBalances.list({
        companyId: resolvedCompanyId,
        branchId: this.database.scope.getStore()?.branchId,
        warehouseId: filters.warehouseId,
        itemId: filters.itemId,
      });
      source = rows.map((row) => {
        const mapped: StockBalanceRecord = {
          companyId: row.companyId,
          warehouseId: row.warehouseId,
          itemId: row.itemId,
          quantityOnHand: new Decimal(row.quantityOnHand).toFixed(4),
          averageUnitCost: new Decimal(row.averageUnitCost).toFixed(4),
          minStockLevel: new Decimal(row.minStockLevel).toFixed(4),
          updatedAt: row.updatedAt.toISOString(),
        };
        this.store.stockBalances.set(this.store.balanceKey(row.warehouseId, row.itemId), mapped);
        return mapped;
      });
    } else {
      source = Array.from(this.store.stockBalances.values()).filter((b) => {
        if (filters.companyId && b.companyId !== filters.companyId) return false;
        if (filters.warehouseId && b.warehouseId !== filters.warehouseId) return false;
        if (filters.itemId && b.itemId !== filters.itemId) return false;
        return true;
      });
    }

    return source.map((b) => ({
      ...b,
      belowMinimum:
        new Decimal(b.minStockLevel).greaterThan(0) &&
        new Decimal(b.quantityOnHand).lessThanOrEqualTo(new Decimal(b.minStockLevel)),
    }));
  }

  async getLowStockAlerts(companyId?: string) {
    const balances = await this.listBalances({ companyId });
    return balances.filter((b) => b.belowMinimum);
  }

  async getKardex(filters: { warehouseId?: string; itemId?: string } = {}): Promise<InventoryLedgerRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const rows = await repos.inventoryLedger.list({
        companyId: await this.database.resolveCompanyId(),
        branchId: this.database.scope.getStore()?.branchId,
        warehouseId: filters.warehouseId,
        itemId: filters.itemId,
      });
      return rows.map((row) => ({
        id: row.id,
        companyId: row.companyId,
        warehouseId: row.warehouseId,
        itemId: row.itemId,
        movementType: row.movementType,
        quantityDelta: new Decimal(row.quantityDelta).toFixed(4),
        unitCostApplied: new Decimal(row.unitCostApplied).toFixed(4),
        balanceQuantityAfter: new Decimal(row.balanceQuantityAfter).toFixed(4),
        averageUnitCostAfter: new Decimal(row.averageUnitCostAfter).toFixed(4),
        lotCode: row.lotCode ?? undefined,
        referenceType: row.referenceType,
        referenceId: row.referenceId,
        notes: row.notes ?? undefined,
        createdAt: row.createdAt.toISOString(),
      }));
    }

    return this.store.ledger.filter((entry) => {
      if (filters.warehouseId && entry.warehouseId !== filters.warehouseId) return false;
      if (filters.itemId && entry.itemId !== filters.itemId) return false;
      return true;
    });
  }

  async adjustStock(payload: unknown): Promise<InventoryLedgerRecord> {
    const parsed = stockAdjustmentSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Ajuste de inventario inválido', issues: parsed.error.issues });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const wh = await repos.warehouses.findById(data.warehouseId);
      if (!wh) {
        throw new NotFoundException(`Almacén ${data.warehouseId} no encontrado.`);
      }
      const existingBal = await repos.stockBalances.find(data.warehouseId, data.itemId);
      if (existingBal) {
        this.store.stockBalances.set(this.store.balanceKey(data.warehouseId, data.itemId), {
          companyId: existingBal.companyId,
          warehouseId: existingBal.warehouseId,
          itemId: existingBal.itemId,
          quantityOnHand: new Decimal(existingBal.quantityOnHand).toFixed(4),
          averageUnitCost: new Decimal(existingBal.averageUnitCost).toFixed(4),
          minStockLevel: new Decimal(existingBal.minStockLevel).toFixed(4),
          updatedAt: existingBal.updatedAt.toISOString(),
        });
      }
      const entry = this.applyMovement({
        companyId,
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
      const updatedBal = this.getOrInitBalance(companyId, data.warehouseId, data.itemId);
      await repos.stockBalances.upsert({
        companyId,
        warehouseId: data.warehouseId,
        itemId: data.itemId,
        quantityOnHand: updatedBal.quantityOnHand,
        averageUnitCost: updatedBal.averageUnitCost,
        minStockLevel: updatedBal.minStockLevel,
      });
      const ledgerRow = await repos.inventoryLedger.append({
        id: entry.id,
        companyId,
        warehouseId: entry.warehouseId,
        itemId: entry.itemId,
        movementType: entry.movementType,
        quantityDelta: entry.quantityDelta,
        unitCostApplied: entry.unitCostApplied,
        balanceQuantityAfter: entry.balanceQuantityAfter,
        averageUnitCostAfter: entry.averageUnitCostAfter,
        lotCode: entry.lotCode ?? null,
        referenceType: entry.referenceType,
        referenceId: entry.referenceId,
        notes: entry.notes ?? null,
      });
      return {
        ...entry,
        createdAt: ledgerRow.createdAt.toISOString(),
      };
    }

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
