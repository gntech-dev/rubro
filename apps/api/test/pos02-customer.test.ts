import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('POS-02 Customer selection and reprint linkage', () => {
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

  it('links existing customer or Consumidor final on checkout and recovers link on reprint without duplicates', async () => {
    const companyId = 'default-company';

    const imported = await app.inject({
      method: 'POST', url: '/v1/fiscal/rnc/import', headers: { 'x-rubro-role': 'OWNER' },
      payload: { content: '101001577|Cliente POS SRL|DEMO|SERVICIOS|||||01/01/2020|ACTIVO|NORMAL' },
    });
    expect(imported.json().imported).toBe(1);
    const taxpayer = await app.inject({
      method: 'GET', url: '/v1/fiscal/rnc/101001577', headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(taxpayer.json()).toMatchObject({ legalName: 'Cliente POS SRL', taxId: '101001577', status: 'ACTIVO' });

    // Create one customer using a valid RNC (OWNER has customers:write)
    const custRes = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers: { 'x-rubro-role': 'OWNER' },
      payload: {
        companyId,
        legalName: 'Ferretería El Sol SRL',
        taxId: '101001577',
      },
    });
    expect(custRes.statusCode).toBe(201);
    const customer = custRes.json() as { id: string; legalName: string; taxId: string };

    const directory = await app.inject({
      method: 'GET', url: '/v1/customers?companyId=default-company&taxId=101001577',
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(directory.json()).toEqual([expect.objectContaining({ id: customer.id })]);

    // Cashier cannot create customers directly (403)
    const forbiddenCreate = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        legalName: 'Cliente No Autorizado',
      },
    });
    expect(forbiddenCreate.statusCode).toBe(403);

    // Open POS session as CASHIER
    const openRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/sessions/open',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        registerCode: 'CAJA-02',
        cashierName: 'Cajero POS-02',
        openingCashDop: '1000',
      },
    });
    expect(openRes.statusCode).toBe(201);
    const session = openRes.json() as { id: string };

    // Checkout as Consumidor final (no customerId)
    const anonRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'CASH',
        amountTendered: '200',
        items: [{ name: 'Agua mineral', quantity: '1', unitPrice: '100', taxRatePercent: '18' }],
      },
    });
    expect(anonRes.statusCode).toBe(201);
    const anonReceipt = anonRes.json() as {
      receiptNumber: string;
      customerId: string | null;
      customerName: string | null;
      ticket58mm: string;
      ticket80mm: string;
    };
    expect(anonReceipt.customerId).toBeNull();
    expect(anonReceipt.customerName).toBeNull();
    expect(anonReceipt.ticket58mm).toContain('CONSUMIDOR FINAL');

    // Checkout linked to existing customer
    const linkedRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        customerId: customer.id,
        paymentMethod: 'CARD',
        amountTendered: '118',
        items: [{ name: 'Tornillo', quantity: '1', unitPrice: '100', taxRatePercent: '18' }],
      },
    });
    expect(linkedRes.statusCode).toBe(201);
    const linkedReceipt = linkedRes.json() as {
      receiptNumber: string;
      customerId: string | null;
      customerName: string | null;
      customerTaxId: string | null;
      ticket58mm: string;
      ticket80mm: string;
    };
    expect(linkedReceipt.customerId).toBe(customer.id);
    expect(linkedReceipt.customerName).toBe('Ferretería El Sol SRL');
    expect(linkedReceipt.customerTaxId).toBe('101001577');
    expect(linkedReceipt.ticket80mm).toContain('Ferretería El Sol SRL');
    expect(linkedReceipt.ticket80mm).toContain('101001577');

    // Reprint recovers exact customer link
    const reprintRes = await app.inject({
      method: 'GET',
      url: `/v1/accounting/pos/receipts/${linkedReceipt.receiptNumber}`,
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(reprintRes.statusCode).toBe(200);
    expect(reprintRes.json()).toMatchObject({
      receiptNumber: linkedReceipt.receiptNumber,
      customerId: customer.id,
      customerName: 'Ferretería El Sol SRL',
      customerTaxId: '101001577',
    });

    // Reject unknown customerId
    const badCustomerRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/pos/checkout',
      headers: { 'x-rubro-role': 'CASHIER' },
      payload: {
        companyId,
        sessionId: session.id,
        customerId: randomUUID(),
        paymentMethod: 'CASH',
        amountTendered: '118',
        items: [{ name: 'Tornillo', quantity: '1', unitPrice: '100', taxRatePercent: '18' }],
      },
    });
    expect(badCustomerRes.statusCode).toBe(400);

    // Verify no duplicate customer was created
    const listCustomers = await app.inject({
      method: 'GET',
      url: `/v1/customers?companyId=${companyId}`,
      headers: { 'x-rubro-role': 'CASHIER' },
    });
    expect(listCustomers.statusCode).toBe(200);
    expect(listCustomers.json()).toHaveLength(1);
  });
});
