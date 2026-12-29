import { describe, expect, it } from 'vitest';
import {
  createPurchaseOrderSchema,
  createSupplierSchema,
  stockTransferSchema,
} from '../src/index.js';

describe('@rubro/shared Phase 2 schemas', () => {
  it('validates formal supplier requires valid RNC/Cedula', () => {
    expect(
      createSupplierSchema.safeParse({
        legalName: 'Suplidor Sin RNC',
        supplierType: 'FORMAL',
      }).success,
    ).toBe(false);

    const valid = createSupplierSchema.parse({
      legalName: 'Suplidor Industrial SRL',
      supplierType: 'FORMAL',
      taxId: '1-01-00157-7',
      defaultItbisRetentionPercent: 30,
      defaultIsrRetentionPercent: 10,
    });
    expect(valid.taxIdNormalized).toBe('101001577');
  });

  it('rejects transfer to same warehouse and validates purchase order', () => {
    expect(
      stockTransferSchema.safeParse({
        fromWarehouseId: 'wh-1',
        toWarehouseId: 'wh-1',
        lines: [{ itemId: 'item-1', quantity: '2' }],
      }).success,
    ).toBe(false);

    const po = createPurchaseOrderSchema.parse({
      supplierId: 'sup-1',
      warehouseId: 'wh-1',
      lines: [{ itemId: 'item-1', name: 'Cemento', quantity: '10', unitCost: '450.00' }],
    });
    expect(po.currency).toBe('DOP');
  });
});
