import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api Auth & Sessions E2E', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
      logger: false,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers user, validates session, rejects wrong password, authorizes RBAC via Bearer token, and revokes on logout', async () => {
    const registerRes = await app.inject({
      method: 'POST',
      url: '/v1/identity/auth/register',
      payload: {
        name: 'Admin Rubro',
        email: 'admin@rubro-test.do',
        password: 'StrongPassword123!',
      },
    });
    expect(registerRes.statusCode).toBe(201);
    const registered = registerRes.json();
    expect(registered.token).toBeTruthy();
    expect(registered.role).toBe('OWNER');

    const meRes = await app.inject({
      method: 'GET',
      url: '/v1/identity/auth/me',
      headers: { authorization: `Bearer ${registered.token}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.email).toBe('admin@rubro-test.do');

    const badLoginRes = await app.inject({
      method: 'POST',
      url: '/v1/identity/auth/login',
      payload: { email: 'admin@rubro-test.do', password: 'WrongPassword!' },
    });
    expect(badLoginRes.statusCode).toBe(401);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/v1/identity/auth/login',
      payload: { email: 'admin@rubro-test.do', password: 'StrongPassword123!' },
    });
    expect(loginRes.statusCode).toBe(201);
    const loggedIn = loginRes.json();
    expect(loggedIn.token).toBeTruthy();

    const prevEnforce = process.env.RUBRO_ENFORCE_AUTH;
    process.env.RUBRO_ENFORCE_AUTH = 'true';
    try {
      const protectedRes = await app.inject({
        method: 'GET',
        url: '/v1/identity/protected-audit',
        headers: { authorization: `Bearer ${loggedIn.token}` },
      });
      expect(protectedRes.statusCode).toBe(200);
      expect(protectedRes.json().ok).toBe(true);
    } finally {
      process.env.RUBRO_ENFORCE_AUTH = prevEnforce;
    }

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/v1/identity/auth/logout',
      headers: { authorization: `Bearer ${loggedIn.token}` },
    });
    expect(logoutRes.statusCode).toBe(201);

    const afterLogoutRes = await app.inject({
      method: 'GET',
      url: '/v1/identity/auth/me',
      headers: { authorization: `Bearer ${loggedIn.token}` },
    });
    expect(afterLogoutRes.statusCode).toBe(401);
  });
});
