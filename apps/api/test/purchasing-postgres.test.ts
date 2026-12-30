import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

async function start() {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    logger: false,
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

// Only run against a disposable, freshly migrated database.
it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('keeps approved orders and audit events after restart', async () => {
  expect(process.env.DATABASE_URL).toBeTruthy();
  expect(process.env.RUBRO_ENFORCE_AUTH).toBe('true');
  let app = await start();
  let token = '';
  async function request(url: string, payload?: Record<string, unknown>) {
    const res = await app.inject({
      method: payload ? 'POST' : 'GET', url: '/v1/' + url,
      headers: token ? { authorization: 'Bearer ' + token } : {}, payload,
    });
    expect(res.statusCode, url).toBe(payload ? 201 : 200);
    return res.json();
  }
  try {
    const session = await request('identity/auth/register', {
      name: 'Rubro QA', email: 'qa@example.invalid', password: randomUUID(),
    });
    token = session.token;
    const companyId = 'default-company';
    const warehouse = await request('inventory/warehouses', { companyId, code: 'ALM-01', name: 'Prueba' });
    const supplier = await request('suppliers', {
      companyId, legalName: 'Prueba SRL', supplierType: 'FORMAL', taxId: '101001577',
    });
    const item = await request('items', {
      companyId, sku: 'TEST-01', name: 'Prueba', itemType: 'PRODUCT', unitPrice: '520.00', taxCategory: 'STANDARD',
    });
    const payload = {
      companyId, warehouseId: warehouse.id, supplierId: supplier.id, currency: 'DOP',
      lines: [{ itemId: item.id, name: item.name, quantity: '10', unitCost: '400.00', taxCategory: 'STANDARD' }],
    };
    const order = await request('purchasing/orders', payload);
    const path = 'purchasing/orders/' + order.id;
    await request(path + '/approve', {});
    await app.close();
    app = await start();
    const saved = await request(path);
    expect(saved).toMatchObject({ poNumber: order.poNumber, status: 'APPROVED', grandTotal: '4720.00' });
    expect(saved.lines[0].itemId).toBe(item.id);
    const events = await request('identity/audit-logs');
    for (const action of ['CREATE', 'APPROVE']) {
      expect(events).toContainEqual(expect.objectContaining({ entityId: order.id, actorUserId: session.user.id, action }));
    }
    await request(path + '/receive', { lines: [{ lineNumber: 1, quantityReceived: '5' }] });
    await app.close();
    app = await start();
    expect((await request(path)).lines[0].quantityReceived).toBe('5.0000');
    const next = await request('purchasing/orders', payload);
    expect(next.poNumber).not.toBe(order.poNumber);
  } finally {
    await app.close();
  }
}, 30000);
