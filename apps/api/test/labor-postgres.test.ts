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

it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('keeps employee changes and DGT-4 events across restarts', async () => {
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
    const companies = app.get(DatabaseService).repositories!.companies;
    const company = await companies.create({ legalName: 'Rubro Demo SRL', taxId: randomUUID().slice(0, 16) });
    token = (await app.get(AuthService).register({
      name: 'Personal QA', email: randomUUID() + '@example.invalid', password: randomUUID(),
    }, { companyId: company.id, role: 'ADMIN' })).token;
    const employee = await request('hr/employees', {
      companyId, firstName: 'Ana', lastName: 'Pérez', cedula: '402-2028973-6',
      position: 'Contadora', department: 'Finanzas', hireDate: '2024-01-15',
      monthlySalaryDop: '50000', payFrequency: 'MONTHLY',
    });
    const edit = (payload: Record<string, unknown>) => app.inject({
      method: 'PATCH', url: '/v1/hr/employees/' + employee.id, headers: { authorization: 'Bearer ' + token }, payload,
    });
    const response = await edit({ monthlySalaryDop: '55000', effectiveDate: '2026-06-01' });
    expect(response.statusCode, response.body).toBe(200);
    const report = 'hr/reports/dgt4?companyId=default-company&period=';
    expect((await app.inject({ method: 'GET', url: '/v1/' + report + '202606', headers: {
      authorization: 'Bearer ' + token,
    } })).statusCode).toBe(400);
    await companies.update(company.id, { legalName: 'Personal QA', taxId: '00118237593' });
    await app.close();
    app = await start();
    expect((await request(report + '202606')).csvContent).toContain('CAMBIO_SALARIO');
    expect((await request(report + '202401')).csvContent).toContain('Pérez');
    expect((await request('hr/employees'))[0].monthlySalaryDop).toBe('55000.0000');
    expect((await edit({ status: 'TERMINATED', effectiveDate: '2026-08-31' })).statusCode).toBe(200);
    await app.close();
    app = await start();
    expect((await request('hr/employees'))[0].status).toBe('TERMINATED');
    expect((await request(report + '202608')).csvContent).toContain('Pérez');
  } finally {
    await app.close();
  }
}, 30000);
