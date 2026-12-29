import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api Phase 2 end-to-end flow', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
      logger: false,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('runs warehouses -> suppliers -> PO approve -> partial receipt/lot -> transfer/alert -> 3-way match', async () => {
    const companyId = 'cmp-p2';

    // 1. Create two warehouses
    const wh1 = (
      await app.inject({
        method: 'POST',
        url: '/v1/inventory/warehouses',
        payload: { companyId, code: 'ALM-01', name: 'Almacén Principal', isDefault: true },
      })
    ).json();
    const wh2 = (
      await app.inject({
        method: 'POST',
        url: '/v1/inventory/warehouses',
        payload: { companyId, code: 'ALM-02', name: 'Almacén Sucursal Santiago' },
      })
    ).json();

    // 2. Create catalog item and set min stock on ALM-01
    const item = (
      await app.inject({
        method: 'POST',
        url: '/v1/items',
        payload: {
          companyId,
          sku: 'CEM-042',
          name: 'Cemento Gris 42.5kg',
          itemType: 'PRODUCT',
          unitPrice: '520.00',
          taxCategory: 'STANDARD',
        },
      })
    ).json();

    await app.inject({
      method: 'PATCH',
      url: '/v1/inventory/min-stock',
      payload: { companyId, warehouseId: wh1.id, itemId: item.id, minStockLevel: '3' },
    });

    // 3. Create formal supplier with RNC & informal supplier with default retentions
    const formalSupplier = (
      await app.inject({
        method: 'POST',
        url: '/v1/suppliers',
        payload: {
          companyId,
          legalName: 'Cementos del Caribe SRL',
          supplierType: 'FORMAL',
          taxId: '1-01-00157-7',
          paymentTermsDays: 30,
        },
      })
    ).json();
    expect(formalSupplier.taxId).toBe('101001577');

    const informalSupplier = (
      await app.inject({
        method: 'POST',
        url: '/v1/suppliers',
        payload: {
          companyId,
          legalName: 'Transporte Don Pedro',
          supplierType: 'INFORMAL',
          taxId: '402-2028973-6',
          defaultItbisRetentionPercent: 100,
          defaultIsrRetentionPercent: 10,
        },
      })
    ).json();
    expect(informalSupplier.defaultItbisRetentionPercent).toBe('100.00');

    // 4. Create PO for 10 units and approve
    const poRes = await app.inject({
      method: 'POST',
      url: '/v1/purchasing/orders',
      payload: {
        companyId,
        supplierId: formalSupplier.id,
        warehouseId: wh1.id,
        currency: 'DOP',
        lines: [
          {
            itemId: item.id,
            name: item.name,
            quantity: '10',
            unitCost: '400.00',
            taxCategory: 'STANDARD',
          },
        ],
      },
    });
    expect(poRes.statusCode).toBe(201);
    const po = poRes.json();
    expect(po.status).toBe('PENDING_APPROVAL');

    const approveRes = await app.inject({
      method: 'POST',
      url: `/v1/purchasing/orders/${po.id}/approve`,
    });
    expect(approveRes.json().status).toBe('APPROVED');

    // 5. Partial receipt of 5 units with lot and expiry
    const rec1 = await app.inject({
      method: 'POST',
      url: `/v1/purchasing/orders/${po.id}/receive`,
      payload: {
        lines: [
          {
            lineNumber: 1,
            quantityReceived: '5',
            lotCode: 'LOTE-2026-A',
            expirationDate: '2027-06-30',
          },
        ],
      },
    });
    expect(rec1.statusCode).toBe(201);

    const poAfterPartial = (
      await app.inject({ method: 'GET', url: `/v1/purchasing/orders/${po.id}` })
    ).json();
    expect(poAfterPartial.status).toBe('PARTIALLY_RECEIVED');

    // 6. Transfer 3 units from ALM-01 to ALM-02 -> ALM-01 drops to 2 (low-stock alert!)
    const trf = await app.inject({
      method: 'POST',
      url: '/v1/inventory/transfers',
      payload: {
        companyId,
        fromWarehouseId: wh1.id,
        toWarehouseId: wh2.id,
        lines: [{ itemId: item.id, quantity: '3' }],
      },
    });
    expect(trf.statusCode).toBe(201);

    const alerts = (
      await app.inject({
        method: 'GET',
        url: `/v1/inventory/alerts/low-stock?companyId=${companyId}`,
      })
    ).json();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].warehouseId).toBe(wh1.id);
    expect(alerts[0].quantityOnHand).toBe('2.0000');

    // 7. 3-way match blocks billing 8 units when only 5 were received
    const mismatchBill = (
      await app.inject({
        method: 'POST',
        url: '/v1/purchasing/bills',
        payload: {
          companyId,
          supplierId: formalSupplier.id,
          purchaseOrderId: po.id,
          vendorFiscalSequence: 'E310000000501',
          lines: [
            {
              poLineNumber: 1,
              itemId: item.id,
              name: item.name,
              quantity: '8',
              unitPrice: '400.00',
              taxCategory: 'STANDARD',
            },
          ],
        },
      })
    ).json();
    expect(mismatchBill.matchStatus).toBe('QUANTITY_MISMATCH');
    expect(mismatchBill.status).toBe('MISMATCH_BLOCKED');

    // 8. Receive remaining 5 units -> PO becomes RECEIVED -> matched bill passes
    await app.inject({
      method: 'POST',
      url: `/v1/purchasing/orders/${po.id}/receive`,
      payload: { lines: [{ lineNumber: 1, quantityReceived: '5' }] },
    });

    const poFinal = (
      await app.inject({ method: 'GET', url: `/v1/purchasing/orders/${po.id}` })
    ).json();
    expect(poFinal.status).toBe('RECEIVED');

    const matchedBill = (
      await app.inject({
        method: 'POST',
        url: '/v1/purchasing/bills',
        payload: {
          companyId,
          supplierId: formalSupplier.id,
          purchaseOrderId: po.id,
          vendorFiscalSequence: 'E310000000502',
          lines: [
            {
              poLineNumber: 1,
              itemId: item.id,
              name: item.name,
              quantity: '10',
              unitPrice: '400.00',
              taxCategory: 'STANDARD',
            },
          ],
        },
      })
    ).json();
    expect(matchedBill.matchStatus).toBe('MATCHED');
    expect(matchedBill.status).toBe('APPROVED_FOR_PAYMENT');
    expect(matchedBill.grandTotal).toBe('4720.00');

    // Verify Kardex recorded every movement
    const kardex = (
      await app.inject({ method: 'GET', url: `/v1/inventory/kardex?itemId=${item.id}` })
    ).json();
    expect(kardex.length).toBeGreaterThanOrEqual(4);
  });
});
