import { DatabaseService } from '../src/modules/database/database.service';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { expect, it } from 'vitest';
import { AuthService } from '../src/modules/identity/auth.service';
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
it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('persists orders, receipts, inventory, bills and audit events across restarts', async () => {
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
    const session = await app.get(AuthService).register({
      name: 'Rubro QA', email: 'qa@example.invalid', password: randomUUID(),
    }, { companyId: await app.get(DatabaseService).resolveCompanyId(), role: 'ADMIN' });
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
    await request(path + '/receive', { lines: [{ lineNumber: 1, quantityReceived: '5', lotCode: 'QA' }] });
    await app.close();
    app = await start();
    expect((await request(path)).lines[0].quantityReceived).toBe('5.0000');
    const query = '?warehouseId=' + warehouse.id + '&itemId=' + item.id;
    const balances = 'inventory/balances' + query;
    expect((await request(balances))[0].quantityOnHand).toBe('5.0000');
    // Two terminals try to receive the last five units. Only one can succeed.
    const receive = () => app.inject({
      method: 'POST', url: '/v1/' + path + '/receive', headers: { authorization: 'Bearer ' + token },
      payload: { lines: [{ lineNumber: 1, quantityReceived: '5', unitCost: '500', lotCode: 'QA' }] },
    });
    const attempts = await Promise.all([receive(), receive()]);
    const codes = attempts.map(result => result.statusCode).sort();
    expect(codes[0]).toBe(201);
    expect([400, 409]).toContain(codes[1]);
    const invoice = {
      companyId, supplierId: supplier.id, purchaseOrderId: order.id, vendorFiscalSequence: 'E310000000501',
      lines: [{ poLineNumber: 1, itemId: item.id, name: item.name, quantity: '10', unitPrice: '400.00', taxCategory: 'STANDARD' }],
    };
    const bill = await request('purchasing/bills', invoice);
    expect(bill.status).toBe('APPROVED_FOR_PAYMENT');
    await app.close();
    app = await start();
    expect((await request(balances))[0]).toMatchObject({
      quantityOnHand: '10.0000', averageUnitCost: '450.0000',
    });
    expect(await request('inventory/kardex' + query)).toHaveLength(2);
    const bills = await request('purchasing/bills?companyId=default-company');
    expect(bills[0]).toMatchObject({ id: bill.id, netPayable: '4720.00' });
    expect(bills[0].lines[0].itemId).toBe(item.id);
    const duplicate = await app.inject({
      method: 'POST', url: '/v1/purchasing/bills', headers: { authorization: 'Bearer ' + token }, payload: invoice,
    });
    expect(duplicate.statusCode).toBe(409);
    expect((await request('payments/aging/payables?companyId=default-company')).totalOpenDop).toBe('4720.0000');
    const period = bill.issueDate.slice(0, 7).replace('-', '');
    expect((await request('fiscal/reports/606?companyId=default-company&period=' + period)).recordCount).toBe(1);
    const next = await request('purchasing/orders', payload);
    expect(next.poNumber).not.toBe(order.poNumber);
  } finally {
    await app.close();
  }
}, 30000);
