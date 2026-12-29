import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api production readiness (DatabaseService, Health, Better Auth & RBAC)', () => {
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

  it('reports version and database connectivity in /health', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.version).toBe('0.1.0');
    expect(body.database).toEqual({ mode: 'in-memory', connected: true });
  });

  it('exposes Better Auth status, RBAC roles matrix, and permission checks', async () => {
    const authRes = await app.inject({ method: 'GET', url: '/v1/identity/auth-status' });
    expect(authRes.statusCode).toBe(200);
    expect(authRes.json().provider).toBe('better-auth');
    expect(authRes.json().databaseMode).toBe('in-memory');

    const rolesRes = await app.inject({ method: 'GET', url: '/v1/identity/roles' });
    expect(rolesRes.statusCode).toBe(200);
    expect(rolesRes.json().roles).toContain('ACCOUNTANT');

    const allowedCheck = await app.inject({
      method: 'POST',
      url: '/v1/identity/check-permission',
      payload: { role: 'ACCOUNTANT', permission: 'audit:read' },
    });
    expect(allowedCheck.json().allowed).toBe(true);

    const deniedCheck = await app.inject({
      method: 'POST',
      url: '/v1/identity/check-permission',
      payload: { role: 'CASHIER', permission: 'payroll:run' },
    });
    expect(deniedCheck.json().allowed).toBe(false);
  });

  it('enforces RBAC guard on /v1/identity/protected-audit', async () => {
    const cashierRes = await app.inject({
      method: 'GET',
      url: '/v1/identity/protected-audit',
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(cashierRes.statusCode).toBe(403);

    const accountantRes = await app.inject({
      method: 'GET',
      url: '/v1/identity/protected-audit',
      headers: { 'x-rubro-role': 'ACCOUNTANT' },
    });
    expect(accountantRes.statusCode).toBe(200);
    expect(accountantRes.json().ok).toBe(true);

    const ownerRes = await app.inject({
      method: 'GET',
      url: '/v1/identity/protected-audit',
      headers: { 'x-rubro-role': 'OWNER' },
    });
    expect(ownerRes.statusCode).toBe(200);
  });
});
