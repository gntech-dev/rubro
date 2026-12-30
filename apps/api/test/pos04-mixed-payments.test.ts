import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('POS-04 Mixed payments and method breakdown', () => {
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

  it('validates mixed payments, splits journal entries, computes net cash change, and summarizes by method', async () => {
    const companyId = 'default-company';

    // Open session
    const openRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/sessions/open',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        registerCode: 'CAJA-04',
        cashierName: 'Cajero POS-04',
        openingCashDop: '1000',
      },
    });
    expect(openRes.statusCode).toBe(201);
    const session = openRes.json() as { id: string };

    // Reject underpaid mixed sale (total = 118.00)
    const underRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'MIXED',
        payments: [
          { method: 'CASH', amount: '50' },
          { method: 'CARD', amount: '50' },
        ],
        items: [{ name: 'Producto A', quantity: '1', unitPrice: '100', taxRatePercent: '18' }],
      },
    });
    expect(underRes.statusCode).toBe(400);

    // Reject electronic exceeding total
    const overCardRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'MIXED',
        payments: [
          { method: 'CASH', amount: '20' },
          { method: 'CARD', amount: '120' },
        ],
        items: [{ name: 'Producto A', quantity: '1', unitPrice: '100', taxRatePercent: '18' }],
      },
    });
    expect(overCardRes.statusCode).toBe(400);

    // Valid mixed sale: total = 118.00, CARD = 50.00, CASH tendered = 100.00 -> change = 32.00, net cash = 68.00
    const okRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'MIXED',
        payments: [
          { method: 'CASH', amount: '100.00' },
          { method: 'CARD', amount: '50.00' },
        ],
        items: [{ name: 'Producto A', quantity: '1', unitPrice: '100', taxRatePercent: '18' }],
      },
    });
    expect(okRes.statusCode).toBe(201);
    const receipt = okRes.json() as {
      receiptNumber: string;
      journalEntryId: string;
      paymentMethod: string;
      changeAmount: string;
      payments: Array<{ method: string; amount: string }>;
      ticket58mm: string;
      ticket80mm: string;
    };
    expect(receipt).toMatchObject({
      paymentMethod: 'MIXED',
      changeAmount: '32.0000',
      payments: [
        { method: 'CASH', amount: '100.00' },
        { method: 'CARD', amount: '50.00' },
      ],
    });
    expect(receipt.ticket58mm).toContain('EFECTIVO');
    expect(receipt.ticket58mm).toContain('TARJETA');
    expect(receipt.ticket80mm).toContain('DEVUELTA');

    // Reprint keeps mixed payment breakdown
    const reprintRes = await app.inject({
      method: 'GET',
      url: `/v1/accounting/pos/receipts/${receipt.receiptNumber}`,
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(reprintRes.statusCode).toBe(200);
    expect(reprintRes.json()).toMatchObject({
      receiptNumber: receipt.receiptNumber,
      paymentMethod: 'MIXED',
      payments: [
        { method: 'CASH', amount: '100.00' },
        { method: 'CARD', amount: '50.00' },
      ],
    });

    // Session expected cash and salesByMethod reflect NET CASH (68.00) and CARD (50.00)
    const sessionRes = await app.inject({
      method: 'GET',
      url: `/v1/accounting/pos/sessions/${session.id}`,
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json()).toMatchObject({
      cashSalesDop: '68.0000',
      expectedCashDop: '1068.0000',
      receiptCount: 1,
      salesByMethod: {
        CASH: '68.0000',
        CARD: '50.0000',
        TRANSFER: '0.0000',
      },
    });
  });
});
