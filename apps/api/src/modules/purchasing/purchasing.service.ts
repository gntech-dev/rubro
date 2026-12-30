import { DatabaseService } from '../database/database.service';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { evaluateThreeWayMatch, Money, type ThreeWayMatchStatus } from '@rubro/core-domain';
import { DominicanTaxCalculator } from '@rubro/locale-do';
import {
  createPurchaseOrderSchema,
  createSupplierBillSchema,
  receiveGoodsSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { InventoryService } from '../inventory/inventory.service';
import {
  Phase2StoreService,
  type GoodsReceiptRecord,
  type PurchaseOrderLineRecord,
  type PurchaseOrderRecord,
  type SupplierBillRecord,
} from '../store/phase2-store.service';
import { SuppliersService } from '../suppliers/suppliers.service';

@Injectable()
export class PurchasingService {
  private readonly taxCalculator = new DominicanTaxCalculator();

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(Phase2StoreService) private readonly store: Phase2StoreService,
    @Inject(SuppliersService) private readonly suppliersService: SuppliersService,
    @Inject(InventoryService) private readonly inventoryService: InventoryService,
  ) {}

  async createPurchaseOrder(payload: unknown, actorUserId?: string): Promise<PurchaseOrderRecord> {
    const parsed = createPurchaseOrderSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de orden de compra inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repo = this.database.repositories?.purchaseOrders;
    const companyId = await this.database.resolveCompanyId();
    if (repo) {
      if (data.companyId !== 'default-company' && data.companyId !== companyId) {
        throw new BadRequestException('Empresa inválida.');
      }
      await this.inventoryService.listWarehouses(companyId);
    }
    await this.suppliersService.getById(data.supplierId);
    this.inventoryService.getWarehouseById(data.warehouseId);

    let subtotal = Money.zero(data.currency);
    let taxTotal = Money.zero(data.currency);
    let grandTotal = Money.zero(data.currency);

    const lines: PurchaseOrderLineRecord[] = data.lines.map((line, index) => {
      const calc = this.taxCalculator.calculateLine({
        quantity: line.quantity,
        unitPrice: Money.from(line.unitCost, data.currency),
        taxCategory: line.taxCategory,
      });

      subtotal = subtotal.add(calc.taxableBase);
      taxTotal = taxTotal.add(calc.taxAmount);
      grandTotal = grandTotal.add(calc.grossTotal);

      return {
        lineNumber: index + 1,
        itemId: line.itemId,
        name: line.name,
        quantityOrdered: new Decimal(line.quantity).toFixed(4),
        quantityReceived: '0.0000',
        unitCost: Money.from(line.unitCost, data.currency).toFixedInternal(),
        taxCategory: line.taxCategory,
        taxAmount: calc.taxAmount.toFixed(2),
        lineTotal: calc.grossTotal.toFixed(2),
      };
    });

    const now = new Date().toISOString();
    const record: PurchaseOrderRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      supplierId: data.supplierId,
      warehouseId: data.warehouseId,
      poNumber: repo ? '' : this.store.nextPoNumber(),
      status: 'PENDING_APPROVAL',
      currency: data.currency,
      expectedDate: data.expectedDate,
      subtotal: subtotal.toFixed(2),
      taxTotal: taxTotal.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
      notes: data.notes,
      lines,
      createdAt: now,
      updatedAt: now,
    };

    if (repo) {
      const number = await repo.create({
        id: record.id, companyId, warehouseId: record.warehouseId, supplierId: record.supplierId,
        status: record.status, currency: record.currency, expectedDate: record.expectedDate,
        subtotal: record.subtotal, taxTotal: record.taxTotal, grandTotal: record.grandTotal,
        notes: record.notes,
      }, lines, actorUserId);
      if (!number) throw new BadRequestException('Proveedor, almacén o artículo no válido para la empresa.');
      return this.getPurchaseOrderById(record.id);
    }
    this.store.purchaseOrders.set(record.id, record);
    return record;
  }

  private async persistedOrders(id?: string): Promise<PurchaseOrderRecord[]> {
    const companyId = await this.database.resolveCompanyId();
    const rows = await this.database.repositories!.purchaseOrders.list(companyId, id);
    return rows.map(row => ({
      ...row, expectedDate: row.expectedDate ?? undefined, notes: row.notes ?? undefined,
      approvedAt: row.approvedAt?.toISOString(), createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(), subtotal: new Decimal(row.subtotal).toFixed(2),
      grandTotal: new Decimal(row.grandTotal).toFixed(2), taxTotal: new Decimal(row.taxTotal).toFixed(2),
      lines: row.lines.map(line => ({
        ...line, taxAmount: new Decimal(line.taxAmount).toFixed(2),
        lineTotal: new Decimal(line.lineTotal).toFixed(2),
      })),
    }));
  }

  async listPurchaseOrders(companyId?: string): Promise<PurchaseOrderRecord[]> {
    if (this.database.repositories) {
      if (companyId && companyId !== 'default-company' && companyId !== await this.database.resolveCompanyId()) return [];
      return this.persistedOrders();
    }
    const all = Array.from(this.store.purchaseOrders.values());
    return companyId ? all.filter((po) => po.companyId === companyId) : all;
  }

  async getPurchaseOrderById(id: string): Promise<PurchaseOrderRecord> {
    const po = this.database.repositories ? (await this.persistedOrders(id))[0] : this.store.purchaseOrders.get(id);
    if (!po) {
      throw new NotFoundException(`Orden de compra ${id} no encontrada.`);
    }
    return po;
  }

  async approvePurchaseOrder(id: string, actorUserId?: string): Promise<PurchaseOrderRecord> {
    const po = await this.getPurchaseOrderById(id);
    if (po.status !== 'DRAFT' && po.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException(
        `La orden ${po.poNumber} no puede aprobarse desde el estado ${po.status}.`,
      );
    }
    const now = new Date().toISOString();
    if (this.database.repositories) {
      const changed = await this.database.repositories.purchaseOrders.transition(
        { ...po, status: 'APPROVED' }, po.status, new Date(po.updatedAt), actorUserId,
      );
      if (!changed) throw new ConflictException('Orden modificada. Actualice la página.');
      return this.getPurchaseOrderById(id);
    }
    po.status = 'APPROVED';
    po.approvedAt = now;
    po.updatedAt = now;
    return po;
  }

  async receiveGoods(poId: string, payload: unknown, actorUserId?: string): Promise<GoodsReceiptRecord> {
    const po = await this.getPurchaseOrderById(poId);
    if (po.status !== 'APPROVED' && po.status !== 'PARTIALLY_RECEIVED') {
      throw new BadRequestException(
        `La orden ${po.poNumber} debe estar APPROVED o PARTIALLY_RECEIVED para recibir mercancía (estado actual: ${po.status}).`,
      );
    }

    const parsed = receiveGoodsSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de recepción inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const warehouseId = data.warehouseId ?? po.warehouseId;
    const previous = po.status;
    const updatedAt = new Date(po.updatedAt);
    if (this.database.repositories) {
      const warehouses = await this.inventoryService.listWarehouses(po.companyId);
      if (!warehouses.some(w => w.id === warehouseId)) throw new BadRequestException('Almacén inválido.');
    }
    this.inventoryService.getWarehouseById(warehouseId);
    if (new Set(data.lines.map(line => line.lineNumber)).size !== data.lines.length) {
      throw new BadRequestException('Líneas duplicadas en la recepción.');
    }

    // Validar primero que ninguna línea exceda lo pendiente por recibir
    for (const lineInput of data.lines) {
      const poLine = po.lines.find((l) => l.lineNumber === lineInput.lineNumber);
      if (!poLine) {
        throw new NotFoundException(`Línea ${lineInput.lineNumber} no existe en ${po.poNumber}.`);
      }

      const pending = new Decimal(poLine.quantityOrdered).minus(new Decimal(poLine.quantityReceived));
      const qtyToReceive = new Decimal(lineInput.quantityReceived);
      if (qtyToReceive.lessThanOrEqualTo(0) || qtyToReceive.greaterThan(pending)) {
        throw new BadRequestException(
          `Cantidad inválida en línea ${lineInput.lineNumber}: pendiente ${pending.toFixed(4)}, recibido ${qtyToReceive.toFixed(4)}.`,
        );
      }
    }

    const receiptId = randomUUID();
    const receiptLines: GoodsReceiptRecord['lines'] = [];

    for (const lineInput of data.lines) {
      const poLine = po.lines.find((l) => l.lineNumber === lineInput.lineNumber)!;
      const qtyToReceive = new Decimal(lineInput.quantityReceived);
      if (this.database.repositories && po.currency !== 'DOP' && lineInput.unitCost === undefined) {
        throw new BadRequestException('Indique el costo unitario en DOP para recibir una compra en moneda extranjera.');
      }
      const unitCost = lineInput.unitCost ?? poLine.unitCost;

      poLine.quantityReceived = new Decimal(poLine.quantityReceived).plus(qtyToReceive).toFixed(4);

      receiptLines.push({
        poLineNumber: lineInput.lineNumber,
        itemId: poLine.itemId,
        quantityReceived: qtyToReceive.toFixed(4),
        unitCost: new Decimal(unitCost).toFixed(4),
        lotCode: lineInput.lotCode,
        expirationDate: lineInput.expirationDate,
      });
    }

    const allReceived = po.lines.every((l) =>
      new Decimal(l.quantityReceived).greaterThanOrEqualTo(new Decimal(l.quantityOrdered)),
    );
    po.status = allReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    po.updatedAt = new Date().toISOString();

    const receipt: GoodsReceiptRecord = {
      id: receiptId,
      companyId: po.companyId,
      purchaseOrderId: po.id,
      warehouseId,
      receiptNumber: this.store.nextReceiptNumber(),
      notes: data.notes,
      lines: receiptLines,
      receivedAt: new Date().toISOString(),
    };

    if (this.database.repositories) {
      const { receivedAt, ...header } = receipt;
      const changed = await this.database.repositories.purchaseOrders.transition(
        po, previous, updatedAt, actorUserId, header,
      );
      if (!changed?.receiptNumber) throw new ConflictException('Orden modificada. Actualice la página.');
      return { ...receipt, receiptNumber: changed.receiptNumber };
    }
    for (const line of receiptLines) {
      this.inventoryService.recordPurchaseReceiptMovement({
        companyId: po.companyId, warehouseId, itemId: line.itemId,
        quantity: line.quantityReceived, unitCost: line.unitCost, receiptId,
        lotCode: line.lotCode, expirationDate: line.expirationDate,
        notes: data.notes ?? `Recepción contra ${po.poNumber}`,
      });
    }
    this.store.goodsReceipts.set(receipt.id, receipt);
    return receipt;
  }

  async createSupplierBill(payload: unknown, actorUserId?: string): Promise<SupplierBillRecord> {
    const parsed = createSupplierBillSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Factura de proveedor inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    const companyId = repos ? await this.database.resolveCompanyId() : data.companyId;
    const supplier = await this.suppliersService.getById(data.supplierId);
    if ((data.companyId !== 'default-company' && data.companyId !== companyId) || supplier.companyId !== companyId) {
      throw new BadRequestException('El proveedor no pertenece a la empresa.');
    }
    const po = data.purchaseOrderId ? await this.getPurchaseOrderById(data.purchaseOrderId) : undefined;

    let subtotal = Money.zero(data.currency);
    let taxTotal = Money.zero(data.currency);
    let grandTotal = Money.zero(data.currency);
    const matchIssues: string[] = [];
    let matchStatus: ThreeWayMatchStatus | undefined = po ? 'MATCHED' : undefined;

    if (po && (po.supplierId !== supplier.id || po.currency !== data.currency || po.companyId !== companyId)) {
      throw new BadRequestException('La empresa, el proveedor y la moneda deben coincidir con la orden.');
    }

    const billLines: SupplierBillRecord['lines'] = data.lines.map((line, index) => {
      const calc = this.taxCalculator.calculateLine({
        quantity: line.quantity,
        unitPrice: Money.from(line.unitPrice, data.currency),
        taxCategory: line.taxCategory,
      });

      subtotal = subtotal.add(calc.taxableBase);
      taxTotal = taxTotal.add(calc.taxAmount);
      grandTotal = grandTotal.add(calc.grossTotal);

      if (po) {
        const poLine = po.lines.find((l) =>
          line.poLineNumber ? l.lineNumber === line.poLineNumber : l.lineNumber === index + 1,
        );
        if (!poLine) {
          matchStatus = 'QUANTITY_MISMATCH';
          matchIssues.push(`La línea ${index + 1} no coincide con ninguna línea de ${po.poNumber}.`);
        } else {
          const check = evaluateThreeWayMatch({
            orderedQty: poLine.quantityOrdered,
            orderedUnitPrice: poLine.unitCost,
            receivedQty: poLine.quantityReceived,
            billedQty: line.quantity,
            billedUnitPrice: line.unitPrice,
            priceTolerancePercent: data.priceTolerancePercent,
          });
          if (check.status !== 'MATCHED') {
            matchStatus = check.status;
            matchIssues.push(...check.issues);
          }
        }
      }

      return {
        poLineNumber: line.poLineNumber,
        itemId: line.itemId,
        name: line.name,
        quantity: new Decimal(line.quantity).toFixed(4),
        unitPrice: Money.from(line.unitPrice, data.currency).toFixedInternal(),
        taxCategory: line.taxCategory,
        taxAmount: calc.taxAmount.toFixed(2),
        lineTotal: calc.grossTotal.toFixed(2),
      };
    });

    const itbisRetentionPercent =
      data.itbisRetentionPercent ?? Number(supplier.defaultItbisRetentionPercent);
    const isrRetentionPercent =
      data.isrRetentionPercent ?? Number(supplier.defaultIsrRetentionPercent);

    const retentions = this.taxCalculator.calculateRetentions({
      taxableBase: subtotal,
      taxAmount: taxTotal,
      taxRetentionPercent: itbisRetentionPercent,
      incomeTaxRetentionPercent: isrRetentionPercent,
    });

    const status: SupplierBillRecord['status'] =
      matchStatus && matchStatus !== 'MATCHED' ? 'MISMATCH_BLOCKED' : 'APPROVED_FOR_PAYMENT';

    const now = new Date().toISOString();
    const bill: SupplierBillRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      supplierId: data.supplierId,
      purchaseOrderId: po?.id,
      vendorFiscalSequence: data.vendorFiscalSequence?.toUpperCase() || undefined,
      status,
      matchStatus,
      matchIssues,
      currency: data.currency,
      subtotal: subtotal.toFixed(2),
      taxTotal: taxTotal.toFixed(2),
      itbisRetained: retentions.taxRetained.toFixed(2),
      isrRetained: retentions.incomeTaxRetained.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
      netPayable: retentions.netPayable.toFixed(2),
      lines: billLines,
      issueDate: now,
      createdAt: now,
    };

    if (repos) {
      const { lines, createdAt, issueDate, ...header } = bill;
      const result = await repos.supplierBills.create({
        ...header, companyId, createdAt: new Date(createdAt), issueDate: new Date(issueDate),
      }, lines, actorUserId);
      if (result === 'duplicate') throw new ConflictException('Comprobante ya registrado para este proveedor.');
      if (result !== 'created') throw new BadRequestException('Proveedor o artículo inválido.');
      return { ...bill, companyId };
    }
    this.store.supplierBills.set(bill.id, bill);
    return bill;
  }

  async listSupplierBills(companyId?: string): Promise<SupplierBillRecord[]> {
    return (await this.store.readBills(companyId)).map(row => row.bill);
  }
}
