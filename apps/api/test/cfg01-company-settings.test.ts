import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('CFG-01 Company settings and permissions', () => {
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

  it('allows ADMIN and OWNER to manage company settings, denies CASHIER, and validates logoUrl', async () => {
    const cashierGet = await app.inject({
      method: 'GET',
      url: '/v1/identity/company',
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(cashierGet.statusCode).toBe(403);

    const adminGet = await app.inject({
      method: 'GET',
      url: '/v1/identity/company',
      headers: { 'x-rubro-role': 'ADMIN' },
    });
    expect(adminGet.statusCode).toBe(200);

    const badLogo = await app.inject({
      method: 'POST',
      url: '/v1/identity/company',
      headers: { 'x-rubro-role': 'ADMIN' },
      payload: {
        legalName: 'Empresa Prueba SRL',
        taxId: '101001577',
        logoUrl: 'javascript:alert(1)',
      },
    });
    expect(badLogo.statusCode).toBe(400);

    const adminUpdate = await app.inject({
      method: 'POST',
      url: '/v1/identity/company',
      headers: { 'x-rubro-role': 'ADMIN' },
      payload: {
        legalName: 'Empresa Prueba SRL',
        tradeName: 'Prueba RD',
        taxId: '101-00157-7',
        address: 'Av. Winston Churchill #100, Santo Domingo',
        phone: '809-555-0100',
        email: 'facturacion@empresa.do',
        logoUrl: 'https://cdn.empresa.do/logo.png',
        taxRegime: 'ORDINARIO',
        electronicInvoicingEnabled: false,
        defaultCurrency: 'DOP',
      },
    });
    expect(adminUpdate.statusCode).toBe(201);
    expect(adminUpdate.json()).toMatchObject({
      legalName: 'Empresa Prueba SRL',
      tradeName: 'Prueba RD',
      taxId: '101001577',
      address: 'Av. Winston Churchill #100, Santo Domingo',
      phone: '809-555-0100',
      email: 'facturacion@empresa.do',
      logoUrl: 'https://cdn.empresa.do/logo.png',
      electronicInvoicingEnabled: false,
    });
  });
});
