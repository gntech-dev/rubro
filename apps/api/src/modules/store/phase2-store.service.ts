import { Injectable } from '@nestjs/common';
import type { CurrencyCode, InventoryMovementType, ThreeWayMatchStatus } from '@rubro/core-domain';
import type { TaxRateCategory } from '@rubro/fiscal-engine';

export interface WarehouseRecord {
  id: string;
  companyId: string;
  branchId: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface StockBalanceRecord {
  companyId: string;
  warehouseId: string;
  itemId: string;
  quantityOnHand: string;
  averageUnitCost: string;
  minStockLevel: string;
  updatedAt: string;
}

export interface InventoryLotRecord {
  id: string;
  companyId: string;
  warehouseId: string;
  itemId: string;
  lotCode: string;
  expirationDate?: string;
  remainingQuantity: string;
  unitCost: string;
  createdAt: string;
}

export interface InventoryLedgerRecord {
  id: string;
  companyId: string;
  warehouseId: string;
  itemId: string;
  movementType: InventoryMovementType;
  quantityDelta: string;
  unitCostApplied: string;
  balanceQuantityAfter: string;
  averageUnitCostAfter: string;
  lotCode?: string;
  referenceType: string;
  referenceId: string;
  notes?: string;
  createdAt: string;
}

export interface InventoryTransferRecord {
  id: string;
  companyId: string;
  transferNumber: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  notes?: string;
  lines: Array<{
    itemId: string;
    quantity: string;
    unitCost: string;
    lotCode?: string;
  }>;
  createdAt: string;
}

export interface SupplierRecord {
  id: string;
  companyId: string;
  legalName: string;
  tradeName?: string;
  supplierType: 'FORMAL' | 'INFORMAL' | 'FOREIGN';
  taxId?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTermsDays: number;
  defaultItbisRetentionPercent: string;
  defaultIsrRetentionPercent: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderLineRecord {
  lineNumber: number;
  itemId: string;
  name: string;
  quantityOrdered: string;
  quantityReceived: string;
  unitCost: string;
  taxCategory: TaxRateCategory;
  taxAmount: string;
  lineTotal: string;
}

export interface PurchaseOrderRecord {
  id: string;
  companyId: string;
  supplierId: string;
  warehouseId: string;
  poNumber: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
  currency: CurrencyCode;
  expectedDate?: string;
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
  notes?: string;
  approvedAt?: string;
  lines: PurchaseOrderLineRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface GoodsReceiptRecord {
  id: string;
  companyId: string;
  purchaseOrderId: string;
  warehouseId: string;
  receiptNumber: string;
  notes?: string;
  lines: Array<{
    poLineNumber: number;
    itemId: string;
    quantityReceived: string;
    unitCost: string;
    lotCode?: string;
    expirationDate?: string;
  }>;
  receivedAt: string;
}

export interface SupplierBillRecord {
  id: string;
  companyId: string;
  supplierId: string;
  purchaseOrderId?: string;
  vendorFiscalSequence?: string;
  status: 'PENDING_MATCH' | 'APPROVED_FOR_PAYMENT' | 'MISMATCH_BLOCKED' | 'PAID' | 'CANCELLED';
  matchStatus?: ThreeWayMatchStatus;
  matchIssues: string[];
  currency: CurrencyCode;
  subtotal: string;
  taxTotal: string;
  itbisRetained: string;
  isrRetained: string;
  grandTotal: string;
  netPayable: string;
  lines: Array<{
    poLineNumber?: number;
    itemId?: string;
    name: string;
    quantity: string;
    unitPrice: string;
    taxCategory: TaxRateCategory;
    taxAmount: string;
    lineTotal: string;
  }>;
  issueDate: string;
  createdAt: string;
}

/**
 * Repositorio en memoria de Fase 2 alineado con el esquema Drizzle de @rubro/database.
 */
@Injectable()
export class Phase2StoreService {
  readonly warehouses = new Map<string, WarehouseRecord>();
  readonly stockBalances = new Map<string, StockBalanceRecord>(); // key: `${warehouseId}:${itemId}`
  readonly lots = new Map<string, InventoryLotRecord>(); // key: `${warehouseId}:${itemId}:${lotCode}`
  readonly ledger: InventoryLedgerRecord[] = []; // Kárdex append-only
  readonly transfers = new Map<string, InventoryTransferRecord>();
  readonly suppliers = new Map<string, SupplierRecord>();
  readonly purchaseOrders = new Map<string, PurchaseOrderRecord>();
  readonly goodsReceipts = new Map<string, GoodsReceiptRecord>();
  readonly supplierBills = new Map<string, SupplierBillRecord>();

  private transferSeq = 0;
  private poSeq = 0;
  private receiptSeq = 0;

  balanceKey(warehouseId: string, itemId: string): string {
    return `${warehouseId}:${itemId}`;
  }

  lotKey(warehouseId: string, itemId: string, lotCode: string): string {
    return `${warehouseId}:${itemId}:${lotCode}`;
  }

  nextTransferNumber(): string {
    this.transferSeq += 1;
    return `TRF-${String(this.transferSeq).padStart(6, '0')}`;
  }

  nextPoNumber(): string {
    this.poSeq += 1;
    return `OC-${String(this.poSeq).padStart(6, '0')}`;
  }

  nextReceiptNumber(): string {
    this.receiptSeq += 1;
    return `REC-${String(this.receiptSeq).padStart(6, '0')}`;
  }
}
