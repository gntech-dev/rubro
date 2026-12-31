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

it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('isolates company, warehouse branch, register and live roles', async () => {
  expect(process.env.DATABASE_URL).toBeTruthy();
  expect(process.env.RUBRO_ENFORCE_AUTH).toBe('true');
  let app = await start();
  const profile = () => ({ name: 'Demo QA', email: randomUUID() + '@example.invalid', password: randomUUID() });
  async function request(token: string, path: string, payload?: Record<string, unknown>, status = payload ? 201 : 200) {
    const res = await app.inject({
      method: payload ? 'POST' : 'GET', url: '/v1/' + path,
      headers: token ? { authorization: 'Bearer ' + token } : {}, payload,
    });
    expect(res.statusCode, path).toBe(status);
    return res.json();
  }
  try {
    const repos = app.get(DatabaseService).repositories!;
    const seed = async () => {
      const company = await repos.companies.create({
        legalName: 'QA', taxId: randomUUID().slice(0, 16),
      });
      return app.get(AuthService).register(profile(), { companyId: company.id, role: 'OWNER' });
    };
    const [a, b] = await Promise.all([seed(), seed()]);
    await request('', 'identity/auth/register', profile(), 403);
    const branch = (token: string, code: string) => request(token, 'identity/branches', { code, name: 'Local '+code });
    const [north, south, other] = await Promise.all([branch(a.token, 'N'), branch(a.token, 'S'), branch(b.token, 'N')]);
    expect(north.companyId).toBe(a.companyId);
    expect(other.companyId).toBe(b.companyId);
    const wh = 'inventory/warehouses';
    const warehouse = (branchId: string, code: string) => ({ code, branchId, name: 'Almacén '+code });
    const [n, s, x] = await Promise.all([
      request(a.token, wh, warehouse(north.id, 'N')),
      request(a.token, wh, warehouse(south.id, 'S')),
      request(b.token, wh, warehouse(other.id, 'N')),
    ]);
    const register = 'identity/members';
    const invite = async (role: string, branchId?: string) => {
      const user = profile();
      const created = await request(a.token, register, { ...user, role, branchId });
      expect(created.token).toBeUndefined();
      return request('', 'identity/auth/login', user);
    };
    const cashier = await invite('CASHIER', north.id);
    const clerk = await invite('WAREHOUSE', south.id);
    const accountant = await invite('ACCOUNTANT');
    expect(await request(cashier.token, 'identity/pos-settings')).toEqual({ electronicInvoicingEnabled: true });
    await request(cashier.token, 'identity/company', undefined, 403);
    await request(cashier.token, register, profile(), 403);
    await request(a.token, register, { ...profile(), role: 'CASHIER', branchId: other.id }, 404);
    await request(cashier.token, wh, warehouse(north.id, 'XX'), 403);
    await request(accountant.token, 'hr/employees', {}, 403);
    await request(accountant.token, 'purchasing/orders', {}, 403);
    const sales = await invite('SALES');
    await request(sales.token, 'payments/accounts', {}, 403);
    await request(sales.token, 'accounting/accounts/seed', {}, 403);
    await request(accountant.token, 'inventory/adjustments', {}, 403);
    await request(clerk.token, wh, warehouse(north.id, 'XX'), 403);
    await request(a.token, wh, warehouse(other.id, 'XX'), 404);
    await request(a.token, wh + '?companyId=' + b.companyId, undefined, 403);
    await request(a.token, wh, { ...warehouse(north.id, 'XX'), companyId: b.companyId }, 403);
    await request(clerk.token, 'inventory/balances?warehouseId=' + n.id, undefined, 404);
    const product = { sku: 'QA', name: 'Artículo QA', itemType: 'PRODUCT', unitPrice: '20', taxCategory: 'STANDARD' };
    const article = await request(a.token, 'items', { ...product, companyId: 'default-company' });
    await request(b.token, 'items/' + article.id, undefined, 404);
    const entry = { itemId: article.id, movementType: 'ADJUSTMENT_IN', quantity: '2', unitCost: '5', reason: 'QA inicial' };
    await request(clerk.token, 'inventory/adjustments', { ...entry, warehouseId: s.id });
    await request(clerk.token, 'inventory/transfers', { fromWarehouseId: s.id, toWarehouseId: n.id, lines: [{ itemId: article.id, quantity: '1' }] }, 404);
    await request(clerk.token, 'inventory/adjustments', { ...entry, warehouseId: n.id }, 404);
    await request(b.token, 'inventory/adjustments', { ...entry, warehouseId: x.id }, 404);
    const pos = 'accounting/pos/sessions/';
    const opening = { companyId: 'default-company', registerCode: 'CAJA-01', cashierName: 'Caja QA', openingCashDop: '0' };
    const [first, second] = await Promise.all([
      request(cashier.token, pos + 'open', opening), request(b.token, pos + 'open', opening),
    ]);
    expect(first.id).not.toEqual(second.id);
    await request(clerk.token, pos + 'open', opening, 403);
    await request(cashier.token, pos + second.id, undefined, 404);
    await request(b.token, pos + first.id + '/close', { countedCashDop: '0' }, 404);
    await app.close();
    app = await start();
    for (const [actor, expected] of [[cashier, n], [clerk, s], [b, x]] as const) {
      expect(await request(actor.token, wh)).toEqual([expect.objectContaining({ id: expected.id })]);
    }
    expect(await request(cashier.token, 'inventory/balances')).toEqual([]);
    expect(await request(clerk.token, 'inventory/balances')).toHaveLength(1);
    expect(await request(clerk.token, 'inventory/kardex')).toHaveLength(1);
    expect(await request(cashier.token, 'inventory/kardex')).toEqual([]);
    expect(await request(b.token, 'inventory/kardex')).toEqual([]);
    expect(await request(cashier.token, pos + first.id)).toMatchObject({ id: first.id });
    const members = app.get(DatabaseService).repositories!.memberships;
    const membership = await members.findByCompanyAndUser(a.companyId, cashier.user.id);
    await members.updateRole(membership!.id, a.companyId, { isActive: false });
    await request(cashier.token, wh, undefined, 401);
  } finally {
    await app.close();
  }
}, 30000);
