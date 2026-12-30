import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('DGII RNC Registry & Customer Search E2E', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    delete process.env.DATABASE_URL;
    app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
      logger: false,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('imports DGII TXT registry, supports lookup by RNC and search by name, and filters customers by taxId', async () => {
    const sampleTxt = [
      '101000001|RUBRO DEMO SRL|RUBRO|SERVICIOS DE SOFTWARE|||||01/01/2020|ACTIVO|NORMAL',
      '130123456|SUPLIDORA EJEMPLO EIRL||COMERCIO|||||10/05/2019|SUSPENDIDO|RST',
    ].join('\n');

    const importRes = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/rnc/import',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: { content: sampleTxt },
    });
    expect(importRes.statusCode).toBe(201);
    const importBody = importRes.json() as { format: string; imported: number; skipped: number };
    expect(importBody.format).toBe('TXT_PIPE');
    expect(importBody.imported).toBe(2);

    const statsRes = await app.inject({
      method: 'GET',
      url: '/v1/fiscal/rnc/stats',
      headers: { 'x-rubro-role': 'OWNER' },
    });
    expect(statsRes.statusCode).toBe(200);
    expect((statsRes.json() as { count: number }).count).toBe(2);

    const lookupRes = await app.inject({
      method: 'GET',
      url: '/v1/fiscal/rnc/101-00000-1',
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(lookupRes.statusCode).toBe(200);
    const taxpayer = lookupRes.json() as { legalName: string; status: string };
    expect(taxpayer.legalName).toBe('RUBRO DEMO SRL');
    expect(taxpayer.status).toBe('ACTIVO');

    const searchRes = await app.inject({
      method: 'GET',
      url: '/v1/fiscal/rnc?q=SUPLIDORA',
      headers: { 'x-rubro-role': 'OWNER' },
    });
    expect(searchRes.statusCode).toBe(200);
    const matches = searchRes.json() as Array<{ taxId: string; status: string }>;
    expect(matches).toHaveLength(1);
    expect(matches[0]?.status).toBe('SUSPENDIDO');

    const customerCreate = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId: 'default-company',
        legalName: 'Cliente Prueba SRL',
        taxId: '101001577',
        fiscalClassification: 'CREDITO_FISCAL',
      },
    });
    expect(customerCreate.statusCode).toBe(201);

    const filterRes = await app.inject({
      method: 'GET',
      url: '/v1/customers?companyId=default-company&taxId=1-01-00157-7',
      headers: { 'x-rubro-role': 'OWNER' },
    });
    expect(filterRes.statusCode).toBe(200);
    const filtered = filterRes.json() as Array<{ taxId: string }>;
    expect(filtered.length).toBeGreaterThanOrEqual(1);
    expect(filtered[0]?.taxId).toBe('101001577');
  });
});
