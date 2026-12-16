import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api HTTP endpoints', () => {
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

  it('GET /health returns operational status', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.country).toBe('DO');
  });

  it('POST /v1/fiscal/validate-tax-id validates RNC and Cedula', async () => {
    const validRnc = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/validate-tax-id',
      payload: { taxId: '1-01-00157-7' },
    });
    expect(validRnc.statusCode).toBe(201);
    expect(validRnc.json()).toMatchObject({
      valid: true,
      kind: 'RNC',
      normalized: '101001577',
    });

    const invalidCedula = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/validate-tax-id',
      payload: { taxId: '402-2028973-4' },
    });
    expect(invalidCedula.statusCode).toBe(201);
    expect(invalidCedula.json().valid).toBe(false);
  });

  it('GET /v1/fiscal/parameters/do resolves effective 2026 RD parameters', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/v1/fiscal/parameters/do?date=2026-03-15',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.smn.monthlySmnDop).toBe('23223.00');
    expect(body.itbisRates.standardPercent).toBe('18');
  });
});
