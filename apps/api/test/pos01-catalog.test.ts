import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureCors } from '../src/cors';
import { AppModule } from '../src/app.module';

describe('POS-01 Catalog categories and images API', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    delete process.env.DATABASE_URL;
    app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
      logger: false,
    });
    configureCors(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows the browser preflight for authenticated cross-origin product edits', async () => {
    const origin = 'http://localhost:3000';
    const response = await app.inject({
      method: 'OPTIONS',
      url: '/v1/items/00000000-0000-4000-8000-000000000001',
      headers: {
        origin,
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(String(response.headers['access-control-allow-methods']).split(/,\s*/)).toContain('PATCH');
    expect(String(response.headers['access-control-allow-headers']).toLowerCase().split(/,\s*/))
      .toEqual(expect.arrayContaining(['authorization', 'content-type']));
  });

  it('preserves legacy items without category/image, edits items, and filters by commercial category', async () => {
    // Legacy item (no category, no imageUrl)
    const legacyRes = await app.inject({
      method: 'POST',
      url: '/v1/items',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId: 'default-company',
        sku: 'LEG-001',
        name: 'Producto Legacy',
        unitPrice: '100.00',
        taxCategory: 'STANDARD',
      },
    });
    expect(legacyRes.statusCode).toBe(201);
    const legacy = legacyRes.json() as { id: string; category?: string; imageUrl?: string };
    expect(legacy.category).toBeUndefined();
    expect(legacy.imageUrl).toBeUndefined();

    // New item with commercial category + imageUrl
    const newRes = await app.inject({
      method: 'POST',
      url: '/v1/items',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId: 'default-company',
        sku: 'BEB-001',
        name: 'Café Santo Domingo',
        category: 'Bebidas',
        imageUrl: 'https://cdn.example.com/cafe.jpg',
        unitPrice: '250.00',
        taxCategory: 'REDUCED',
      },
    });
    expect(newRes.statusCode).toBe(201);
    const created = newRes.json() as {
      id: string;
      category?: string;
      imageUrl?: string;
      taxCategory: string;
    };
    expect(created.category).toBe('Bebidas');
    expect(created.imageUrl).toBe('https://cdn.example.com/cafe.jpg');
    expect(created.taxCategory).toBe('REDUCED');

    // Filter by commercial category
    const filteredRes = await app.inject({
      method: 'GET',
      url: '/v1/items?companyId=default-company&category=bebidas',
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(filteredRes.statusCode).toBe(200);
    const filtered = filteredRes.json() as Array<{ sku: string }>;
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.sku).toBe('BEB-001');

    // Edit legacy item to assign category & imageUrl while keeping taxCategory untouched
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/v1/items/${legacy.id}`,
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        category: 'Ferretería',
        imageUrl: '/images/martillo.png',
      },
    });
    expect(patchRes.statusCode).toBe(200);
    const patched = patchRes.json() as {
      category?: string;
      imageUrl?: string;
      taxCategory: string;
    };
    expect(patched.category).toBe('Ferretería');
    expect(patched.imageUrl).toBe('/images/martillo.png');
    expect(patched.taxCategory).toBe('STANDARD');
  });
});
