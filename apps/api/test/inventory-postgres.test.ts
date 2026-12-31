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

it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('keeps stock, lots and ledger after restart and concurrent writes', async () => {
  expect(process.env.DATABASE_URL).toBeTruthy();
  expect(process.env.RUBRO_ENFORCE_AUTH).toBe('true');
  let app = await start();
  let token = '';
  const companyId = 'default-company';
  async function request(path: string, payload?: Record<string, unknown>) {
    const res = await app.inject({
      method: payload ? 'POST' : 'GET', url: '/v1/' + path,
      headers: token ? { authorization: 'Bearer ' + token } : {}, payload,
    });
    expect(res.statusCode, path + res.body).toBe(payload ? 201 : 200);
    return res.json();
  }
  try {
    const company = await app.get(DatabaseService).repositories!.companies.create({
      legalName: 'Inventario QA', taxId: randomUUID().slice(0, 16),
    });
    token = (await app.get(AuthService).register({
      name: 'Inventario QA', email: randomUUID() + '@example.invalid', password: randomUUID(),
    }, { companyId: company.id, role: 'ADMIN' })).token;
    const warehouse = (code: string) => request('inventory/warehouses', { code, name: 'Almacén ' + code });
    const a = await warehouse('A');
    const b = await warehouse('B');
    const { id: itemId } = await request('items', {
      companyId, sku: 'QA', name: 'Artículo QA', itemType: 'PRODUCT', unitPrice: '100', taxCategory: 'STANDARD',
    });
    const entry = { itemId, movementType: 'ADJUSTMENT_IN', reason: 'Inicial' };
    await request('inventory/adjustments', { ...entry, warehouseId: a.id, quantity: '10', unitCost: '40', lotCode: 'L1' });
    await request('inventory/adjustments', { ...entry, warehouseId: b.id, quantity: '2', unitCost: '100' });
    const transfer = (...amounts: string[]) => app.inject({
      method: 'POST', url: '/v1/inventory/transfers', headers: { authorization: 'Bearer ' + token },
      payload: { fromWarehouseId: a.id, toWarehouseId: b.id,
        lines: amounts.map(quantity => ({ itemId, quantity, lotCode: 'L1' })) },
    });
    const balance = async (warehouseId: string) => (await request('inventory/balances?warehouseId=' + warehouseId))[0];
    const first = await transfer('4');
    expect(first.statusCode, first.body).toBe(201);
    expect(Number((await balance(b.id)).averageUnitCost)).toBe(60);
    expect((await transfer('1', '12')).statusCode).toBe(400);
    const results = await Promise.all([transfer('4'), transfer('4')]);
    expect(results.map(r => r.statusCode).sort()).toEqual([201, 400]);
    await app.close();
    app = await start();
    expect(Number((await balance(a.id)).quantityOnHand)).toBe(2);
    expect(Number((await balance(b.id)).quantityOnHand)).toBe(10);
    expect(await request('inventory/kardex')).toHaveLength(6);
    const reverse = await request('inventory/transfers', {
      fromWarehouseId: b.id, toWarehouseId: a.id, lines: [{ itemId, quantity: '8', lotCode: 'L1' }],
    });
    expect(reverse.transferNumber).toBe('TRF-000003');
    expect(Number((await balance(a.id)).quantityOnHand)).toBe(10);
  } finally {
    await app.close();
  }
}, 30000);
