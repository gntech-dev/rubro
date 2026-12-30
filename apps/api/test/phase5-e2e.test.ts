import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api Phase 5 accounting-lite & lightweight POS end-to-end flow', () => {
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

  it('separates purchasing approval, purchasing writes and POS access from read permissions', async () => {
    for (const [role, url] of [
      ['ACCOUNTANT', '/v1/accounting/pos/sessions/open'],
      ['ACCOUNTANT', '/v1/purchasing/orders'],
      ['ACCOUNTANT', '/v1/purchasing/bills'],
      ['WAREHOUSE', '/v1/purchasing/orders/test/approve'],
    ] as const) {
      const result = await app.inject({ method: 'POST', url, headers: { 'x-rubro-role': role } });
      expect(result.statusCode).toBe(403);
    }
  });

  it('seeds DR chart of accounts, auto-posts modules, verifies reports, and runs full POS cash cycle', async () => {
    const companyId = 'cmp-p5';

    // 1. Seed DR standard chart of accounts (17 accounts)
    const seedRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/accounts/seed',
      payload: { companyId },
    });
    expect(seedRes.statusCode).toBe(201);
    expect(seedRes.json()).toHaveLength(17);

    // 2. Reject unbalanced manual journal entry
    const badEntry = await app.inject({
      method: 'POST',
      url: '/v1/accounting/journal-entries',
      payload: {
        companyId,
        entryDate: '2026-06-30',
        description: 'Asiento malo',
        lines: [
          { accountCode: '1101', debit: '1000.00', credit: '0' },
          { accountCode: '3101', debit: '0', credit: '900.00' },
        ],
      },
    });
    expect(badEntry.statusCode).toBe(400);

    // 3. Auto-post sale, purchase, payment, and payroll
    const saleRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/auto-post/sale',
      payload: {
        companyId,
        entryDate: '2026-06-10',
        subtotal: '20000.00',
        taxTotal: '3600.00',
        cogsAmount: '8000.00',
        isCash: false,
      },
    });
    expect(saleRes.statusCode).toBe(201);

    const purchaseRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/auto-post/purchase',
      payload: {
        companyId,
        entryDate: '2026-06-11',
        subtotal: '10000.00',
        taxTotal: '1800.00',
        itbisRetained: '540.00',
        isrRetained: '1000.00',
      },
    });
    expect(purchaseRes.statusCode).toBe(201);

    const paymentRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/auto-post/payment',
      payload: {
        companyId,
        entryDate: '2026-06-15',
        direction: 'INCOMING',
        amount: '23600.00',
      },
    });
    expect(paymentRes.statusCode).toBe(201);

    const payrollRes = await app.inject({
      method: 'POST',
      url: '/v1/accounting/auto-post/payroll',
      payload: {
        companyId,
        entryDate: '2026-06-30',
        grossTotal: '5000.00',
        employeeTssTotal: '295.50',
        isrWithheldTotal: '0.00',
        employerTssTotal: '814.50',
      },
    });
    expect(payrollRes.statusCode).toBe(201);

    // 4. Open POS cash register -> checkout -> close with cash count
    const openRes = await app.inject({
      method: 'POST',
      headers: { 'x-rubro-role': 'CASHIER' },
      url: '/v1/accounting/pos/sessions/open',
      payload: {
        companyId,
        registerCode: 'CAJA-01',
        cashierName: 'Laura Díaz',
        openingCashDop: '5000.00',
      },
    });
    expect(openRes.statusCode).toBe(201);
    const session = openRes.json();

    const checkoutRes = await app.inject({
      method: 'POST',
      headers: { 'x-rubro-role': 'CASHIER' },
      url: '/v1/accounting/pos/checkout',
      payload: {
        companyId,
        sessionId: session.id,
        paymentMethod: 'CASH',
        amountTendered: '1000.00',
        items: [{ sku: 'CAF-01', name: 'Café Santo Domingo', quantity: '2', unitPrice: '350.00', taxRatePercent: '16' }],
      },
    });
    expect(checkoutRes.statusCode).toBe(201);
    const receipt = checkoutRes.json();
    expect(receipt.grandTotal).toBe('812.0000');
    expect(receipt.changeAmount).toBe('188.0000');
    expect(receipt.ticket58mm).toContain('DEVUELTA');
    expect(receipt.ticket80mm).toContain('POS-000001');

    const closeRes = await app.inject({
      method: 'POST',
      headers: { 'x-rubro-role': 'CASHIER' },
      url: `/v1/accounting/pos/sessions/${session.id}/close`,
      payload: {
        countedCashDop: '5812.00',
        notes: 'Cuadre exacto',
      },
    });
    expect(closeRes.statusCode).toBe(201);
    expect(closeRes.json().differenceDop).toBe('0.0000');
    expect(closeRes.json().status).toBe('CLOSED');

    // 5. Verify General Ledger, Trial Balance, and Income Statement
    const ledger = (
      await app.inject({
        method: 'GET',
        url: `/v1/accounting/reports/general-ledger?companyId=${companyId}&accountCode=1103`,
      })
    ).json();
    expect(ledger).toHaveLength(2);
    expect(ledger[1].runningBalance).toBe('0.0000');

    const trial = (
      await app.inject({
        method: 'GET',
        url: `/v1/accounting/reports/trial-balance?companyId=${companyId}`,
      })
    ).json();
    expect(trial.isBalanced).toBe(true);

    const income = (
      await app.inject({
        method: 'GET',
        url: `/v1/accounting/reports/income-statement?companyId=${companyId}`,
      })
    ).json();
    expect(income.totalRevenue).toBe('20700.0000'); // 20000 + 700 POS
    expect(income.totalCogs).toBe('8000.0000');
    expect(income.grossProfit).toBe('12700.0000');
  });
});
