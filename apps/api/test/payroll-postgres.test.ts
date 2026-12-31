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

it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('keeps approved payroll and bank details across restarts', async () => {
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
      legalName: 'Nómina QA', taxId: '40220289736',
    });
    token = (await app.get(AuthService).register({
      name: 'Nómina QA', email: randomUUID() + '@example.invalid', password: randomUUID(),
    }, { companyId: company.id, role: 'ADMIN' })).token;
    const employee = await request('hr/employees', {
      companyId, firstName: 'Ana', lastName: 'Pérez', cedula: '402-2028973-6', nss: '112233445',
      position: 'Contadora', department: 'Finanzas', hireDate: '2024-01-15',
      monthlySalaryDop: '50000', payFrequency: 'MONTHLY', bankName: 'Banco QA', bankAccountNumber: '789012345',
    });
    const periodLabel = '2026-06';
    await request('hr/novelties', { companyId, employeeId: employee.id, periodLabel, noveltyType: 'OVERTIME', amount: '5000' });
    await app.close();
    app = await start();
    const headers = { authorization: 'Bearer ' + token };
    const submit = () => app.inject({ method: 'POST', url: '/v1/hr/payroll-runs', headers,
      payload: { companyId, periodLabel, periodStart: '2026-06-01', periodEnd: '2026-06-30', payDate: '2026-06-30' },
    });
    const results = await Promise.all([submit(), submit()]);
    expect(results.map(r => r.statusCode).sort()).toEqual([201, 409]);
    const run = results.find(r => r.statusCode === 201)!.json();
    expect(run.grossTotalDop).toBe('55000.0000');
    const path = 'hr/payroll-runs/' + run.id;
    const ach = await request(path + '/ach');
    expect(ach.csvContent).toContain('789012345');
    expect((await app.inject({ method: 'PATCH', url: '/v1/hr/employees/' + employee.id, headers,
      payload: { bankAccountNumber: '555555555' } })).statusCode).toBe(200);
    await app.close();
    app = await start();
    expect(await request('hr/payroll-runs')).toEqual([run]);
    expect(await request(path)).toEqual(run);
    expect((await request(path + '/ach')).csvContent).toEqual(ach.csvContent);
    await request(path + '/suir-plus');
    const pdf = await app.inject({ method: 'GET', url: '/v1/' + path + '/payslips/' + employee.id + '/pdf', headers });
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
    const next = await request('hr/payroll-runs', { companyId, periodLabel: '2026-07',
      periodStart: '2026-07-01', periodEnd: '2026-07-31', payDate: '2026-07-31' });
    expect(next.runNumber).toBe('NOM-000002');
    expect(next.grossTotalDop).toBe('50000.0000');
  } finally {
    await app.close();
  }
}, 30000);
