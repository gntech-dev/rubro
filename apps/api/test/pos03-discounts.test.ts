import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('POS-03 Authorized discounts', () => {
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

  it('enforces authorization, reason, line limits, exact rounding, and reprint persistence', async () => {
    const companyId = 'default-company';

    // Open session as OWNER (in-memory mode tracks actorUserId = undefined)
    const openRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/sessions/open',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId,
        registerCode: 'CAJA-03',
        cashierName: 'Propietario',
        openingCashDop: '1000',
      },
    });
    expect(openRes.statusCode).toBe(201);
    const session = openRes.json() as { id: string };

    // CASHIER cannot apply discount -> 403
    const deniedRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'CASH',
        amountTendered: '200',
        discountReason: 'Cliente frecuente',
        items: [{ name: 'Café', quantity: '1', unitPrice: '100', discountAmount: '10', taxRatePercent: '18' }],
      },
    });
    expect(deniedRes.statusCode).toBe(403);

    // OWNER without reason -> 400
    const noReasonRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'CASH',
        amountTendered: '200',
        items: [{ name: 'Café', quantity: '1', unitPrice: '100', discountAmount: '10', taxRatePercent: '18' }],
      },
    });
    expect(noReasonRes.statusCode).toBe(400);

    // Discount exceeding line amount -> 400
    const excessiveRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'CASH',
        amountTendered: '100',
        discountReason: 'Error de prueba',
        items: [{ name: 'Café', quantity: '1', unitPrice: '100', discountAmount: '101', taxRatePercent: '18' }],
      },
    });
    expect(excessiveRes.statusCode).toBe(400);

    // Authorized discount with mixed tax-excluded and tax-included lines & rounding
    // Line 1: 1 x 100.00 - 10.005 (rounds to 10.01) = 89.99 net + 16.20 ITBIS (18%) = 106.19
    // Line 2: 1 x 118.00 (incl. 18%) - 18.00 = 100.00 gross -> 84.75 net + 15.25 ITBIS = 100.00
    // Totals: discount = 28.01, subtotal = 174.74, tax = 31.45, grand = 206.19
    const okRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'ADMIN' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'CARD',
        amountTendered: '206.19',
        discountReason: 'Promoción apertura',
        items: [
          { name: 'Taza', quantity: '1', unitPrice: '100.00', discountAmount: '10.005', taxRatePercent: '18', priceIncludesTax: false },
          { name: 'Termo', quantity: '1', unitPrice: '118.00', discountAmount: '18.00', taxRatePercent: '18', priceIncludesTax: true },
        ],
      },
    });
    expect(okRes.statusCode).toBe(201);
    const receipt = okRes.json() as {
      receiptNumber: string;
      discountTotal: string;
      discountReason: string;
      discountAuthorizedByName: string;
      subtotal: string;
      taxTotal: string;
      grandTotal: string;
      ticket58mm: string;
      ticket80mm: string;
    };
    expect(receipt).toMatchObject({
      discountTotal: '28.0100',
      discountReason: 'Promoción apertura',
      discountAuthorizedByName: 'ADMIN',
      subtotal: '174.7400',
      taxTotal: '31.4500',
      grandTotal: '206.1900',
    });
    expect(okRes.json().items.map((line: { lineTax: string }) => line.lineTax)).toEqual(['16.20', '15.25']);
    const denied = await app.inject({
      method: 'POST', url: '/v1/accounting/pos/receipts/' + receipt.receiptNumber + '/return-preview',
      headers: { 'x-rubro-role': 'CASHIER' }, payload: { lineIndex: 0, quantity: 1 },
    });
    expect(denied.statusCode).toBe(403);
    expect(receipt.ticket58mm).toContain('DESCUENTO');
    expect(receipt.ticket80mm).toContain('Promoción apertura');
    expect(receipt.ticket80mm).toContain('ADMIN');

    // Reprint recovers exact discount audit fields
    const reprintRes = await app.inject({
      method: 'GET',
      url: `/v1/accounting/pos/receipts/${receipt.receiptNumber}`,
      headers: { 'x-rubro-role': 'ADMIN' },
    });
    expect(reprintRes.statusCode).toBe(200);
    expect(reprintRes.json()).toMatchObject({
      receiptNumber: receipt.receiptNumber,
      discountTotal: '28.0100',
      discountReason: 'Promoción apertura',
      discountAuthorizedByName: 'ADMIN',
    });
  });
});
