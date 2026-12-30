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

it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('keeps unique payment numbers and balances after restart and concurrent writes', async () => {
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
    expect(res.statusCode, path).toBe(payload ? 201 : 200);
    return res.json();
  }
  try {
    token = (await app.get(AuthService).register({
      name: 'Tesorería QA', email: randomUUID() + '@example.invalid', password: randomUUID(),
    }, { companyId: await app.get(DatabaseService).resolveCompanyId(), role: 'ADMIN' })).token;
    const account = await request('payments/accounts', {
      companyId, code: randomUUID().slice(0, 12), name: 'Banco QA', accountType: 'BANK',
    });
    const post = (amount: string, direction = 'INCOMING') => request('payments', {
      companyId, treasuryAccountId: account.id, direction, method: 'BANK_TRANSFER_ACH',
      amount, paymentDate: '2026-12-30', isAdvance: true,
    });
    const first = await post('10.10');
    await app.close();
    app = await start();
    const [second, third] = await Promise.all([post('5.20'), post('1.15', 'OUTGOING')]);
    const numbers = [first, second, third].map(row => row.paymentNumber);
    expect(new Set(numbers).size).toBe(3);
    for (const value of numbers) expect(value).toMatch(/^PAG-\d{6,}$/);
    await app.close();
    app = await start();
    const rows = await request('payments/accounts?companyId=' + companyId);
    expect(rows.find((row: { id: string }) => row.id === account.id).currentBalance).toBe('14.1500');
  } finally {
    await app.close();
  }
}, 30000);
