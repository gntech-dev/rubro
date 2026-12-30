import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { expect, it } from 'vitest';
import { DatabaseService } from '../src/modules/database/database.service';
import { AuthService } from '../src/modules/identity/auth.service';
import { AppModule } from '../src/app.module';

async function start() {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    logger: false,
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

// Only run against a disposable, freshly migrated database.
it.runIf(process.env.RUBRO_TEST_POSTGRES === 'true')('recovers a register, replays checkout once and closes against actual cash', async () => {
  expect(process.env.DATABASE_URL).toBeTruthy();
  expect(process.env.RUBRO_ENFORCE_AUTH).toBe('true');
  let app = await start();
  let token = '';
  const companyId = 'default-company';
  const pos = 'accounting/pos/';
  async function request(url: string, payload?: Record<string, unknown>, key?: string, status = payload ? 201 : 200) {
    const res = await app.inject({
      method: payload ? 'POST' : 'GET', url: '/v1/' + url,
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...(key ? { 'idempotency-key': key } : {}),
      }, payload,
    });
    expect(res.statusCode, url).toBe(status);
    return res.json();
  }
  const register = async (name: string) => app.get(AuthService).register({
    name, email: randomUUID() + '@example.invalid', password: randomUUID(),
  }, { companyId: await app.get(DatabaseService).resolveCompanyId(), role: 'ADMIN' });
  try {
    const cashier = await register('Cajero QA');
    const other = await register('Otra caja');
    token = cashier.token;
    const opening = { companyId, registerCode: 'CAJA-01', cashierName: 'Cajero QA', openingCashDop: '5000' };
    const session = await request(pos + 'sessions/open', opening);
    const turn = pos + 'sessions/' + session.id;
    await request(pos + 'sessions/open', { ...opening, registerCode: ' caja-01 ' }, undefined, 409);
    const sale = {
      companyId, sessionId: session.id, paymentMethod: 'CASH', amountTendered: '1000',
      items: [{ name: 'Café', quantity: '2', unitPrice: '350', taxRatePercent: '16' }],
    };
    const checkout = pos + 'checkout';
    const key = randomUUID();
    const [a, b] = await Promise.all([request(checkout, sale, key), request(checkout, sale, key)]);
    expect(b).toEqual(a);
    expect(a.changeAmount).toBe('188.0000');
    expect(a.ticket58mm).toContain('DEVUELTA');
    expect(a.ticket80mm).toContain(a.receiptNumber);
    await request(checkout, { ...sale, amountTendered: '1100' }, key, 409);
    await app.close();
    app = await start();
    expect(await request(checkout, sale, key)).toEqual(a);
    const receiptPath = pos + 'receipts/' + a.receiptNumber;
    expect(await request(receiptPath)).toEqual(a);
    token = other.token;
    await request(receiptPath, undefined, undefined, 404);
    await request(turn, undefined, undefined, 404);
    await request(turn + '/close', { countedCashDop: '0' }, undefined, 404);
    token = cashier.token;
    await request(checkout, { ...sale, paymentMethod: 'CARD', amountTendered: '811' }, randomUUID(), 400);
    const card = await request(checkout, { ...sale, paymentMethod: 'CARD', amountTendered: '812' }, randomUUID());
    expect(card.receiptNumber).not.toBe(a.receiptNumber);
    const customer = await request('customers', { companyId, legalName: 'Cliente POS SRL', taxId: '101001577' });
    await request(checkout, { ...sale, customerId: randomUUID() }, randomUUID(), 400);
    const linkedKey = randomUUID();
    const linked = await request(checkout, { ...sale, customerId: customer.id, paymentMethod: 'CARD', amountTendered: '812' }, linkedKey);
    expect(linked).toMatchObject({ customerId: customer.id, customerName: 'Cliente POS SRL', customerTaxId: '101001577' });
    expect(linked.ticket80mm).toContain('Cliente POS SRL');
    expect(await request(pos + 'receipts/' + linked.receiptNumber)).toEqual(linked);
    const discSale = {
      ...sale,
      paymentMethod: 'CARD',
      amountTendered: '696',
      items: [{ name: 'Café', quantity: '2', unitPrice: '350', discountAmount: '100', taxRatePercent: '16' }],
    };
    await request(checkout, discSale, randomUUID(), 400);
    const discounted = await request(checkout, { ...discSale, discountReason: 'Promo QA' }, randomUUID());
    expect(discounted).toMatchObject({
      discountTotal: '100.0000',
      discountReason: 'Promo QA',
      discountAuthorizedBy: cashier.user.id,
      subtotal: '600.0000',
      taxTotal: '96.0000',
      grandTotal: '696.0000',
    });
    expect(discounted.ticket80mm).toContain('DESCUENTO');
    expect(await request(pos + 'receipts/' + discounted.receiptNumber)).toEqual(discounted);
    const mixedKey = randomUUID();
    const mixedSale = {
      ...sale,
      paymentMethod: 'MIXED',
      amountTendered: undefined,
      payments: [
        { method: 'CASH', amount: '500' },
        { method: 'TRANSFER', amount: '400' },
      ],
    };
    const mixed = await request(checkout, mixedSale, mixedKey);
    expect(mixed).toMatchObject({
      paymentMethod: 'MIXED',
      changeAmount: '88.0000',
      payments: [
        { method: 'CASH', amount: '500.00' },
        { method: 'TRANSFER', amount: '400.00' },
      ],
    });
    expect(await request(checkout, mixedSale, mixedKey)).toEqual(mixed);
    expect(await request(pos + 'sessions/active?registerCode=caja-01')).toMatchObject({
      id: session.id,
      cashSalesDop: '1224.0000',
      expectedCashDop: '6224.0000',
      salesByMethod: {
        CASH: '1224.0000',
        TRANSFER: '400.0000',
      },
    });
    const entries = await request('accounting/journal-entries?companyId=default-company');
    expect(entries.filter((e: { referenceId: string }) => e.referenceId === a.receiptNumber))
      .toEqual([expect.objectContaining({ id: a.journalEntryId, totalDebit: '812.00', totalCredit: '812.00' })]);
    expect(card.ticket80mm).toContain('TARJETA');
    const warehouse = await request('inventory/warehouses', { companyId, code: 'POS-TEST', name: 'Mostrador' });
    const article = await request('items', {
      companyId, sku: 'POS-TEST', barcode: '7891234567890', name: 'Café molido', itemType: 'PRODUCT',
      unitPrice: '118.00', taxCategory: 'STANDARD', priceIncludesTax: true,
    });
    await request('inventory/adjustments', {
      companyId, warehouseId: warehouse.id, itemId: article.id, quantity: '3', unitCost: '60',
      movementType: 'ADJUSTMENT_IN', reason: 'Apertura POS',
    });
    const line = {
      itemId: article.id, sku: article.sku, name: article.name, quantity: '2',
      unitPrice: '118', taxRatePercent: '18', priceIncludesTax: true,
    };
    const held = pos + 'held-carts';
    const draft = {
      label: 'Mostrador', sessionId: session.id, warehouseId: warehouse.id, customerId: customer.id,
      lines: [{ itemId: article.id, quantity: 2 }],
    };
    const first = await request(held, draft);
    const saved = await request(held, { ...draft, replaceId: first.id });
    const waiting = await request(held, { ...draft, label: 'Otra venta' });
    const resume = held + '/' + saved.id + '/resume';
    await request(held + '/' + first.id + '/resume', { sessionId: session.id }, undefined, 404);
    expect(await request('accounting/journal-entries?companyId=default-company')).toHaveLength(entries.length);
    await app.close();
    app = await start();
    token = other.token;
    expect(await request(held)).toEqual([]);
    const second = await request(pos + 'sessions/open', { ...opening, registerCode: 'CAJA-02' });
    await request(resume, { sessionId: second.id }, undefined, 404);
    await request(held + '/' + saved.id + '/discard', {}, undefined, 404);
    token = cashier.token;
    expect(await request(held)).toHaveLength(2);
    const changePrice = async (unitPrice: string) => {
      const res = await app.inject({
        method: 'PATCH', url: '/v1/items/' + article.id,
        headers: { authorization: 'Bearer ' + token }, payload: { unitPrice },
      });
      expect(res.statusCode).toBe(200);
    };
    await changePrice('125');
    const current = await request(resume, { sessionId: session.id });
    expect(current.changed).toEqual([article.name]);
    expect(current.lines[0].unitPrice).toBe('125.0000');
    expect(current.customerId).toBe(customer.id);
    await changePrice('118');
    expect((await request(resume, { sessionId: session.id })).changed).toEqual([]);
    expect((await request('inventory/balances?warehouseId=' + warehouse.id))[0].quantityOnHand).toBe('3.0000');
    const cart = { ...sale, heldCartId: saved.id, warehouseId: warehouse.id, items: [line], paymentMethod: 'TRANSFER', amountTendered: '236' };
    await request(checkout, { ...cart, items: [{ ...line, unitPrice: '1' }], amountTendered: '2' }, randomUUID(), 409);
    const cartKey = randomUUID();
    const product = await request(checkout, cart, cartKey);
    expect(product).toMatchObject({ subtotal: '200.0000', taxTotal: '36.0000' });
    expect(await request(checkout, cart, cartKey)).toEqual(product);
    await request(checkout, cart, randomUUID(), 409);
    expect(await request(held)).toHaveLength(1);
    await request(held + '/' + waiting.id + '/resume', { sessionId: session.id }, undefined, 409);
    expect((await request(held))[0].id).toBe(waiting.id);
    await request(held + '/' + waiting.id + '/discard', {});
    expect(await request(held)).toEqual([]);
    const filter = '?warehouseId=' + warehouse.id + '&itemId=' + article.id;
    const journals = await request('accounting/journal-entries?companyId=default-company');
    const posted = journals.find((e: { id: string }) => e.id === product.journalEntryId);
    expect(posted.totalDebit).toBe('356.00');
    expect(posted.totalCredit).toBe('356.00');
    expect(posted.lines).toContainEqual(expect.objectContaining({ accountCode: '5101', debit: '120.00' }));
    await request(turn + '/close', { countedCashDop: '6222' });
    await app.close();
    app = await start();
    const preview = pos + 'receipts/' + product.receiptNumber + '/return-preview';
    const one = { lineIndex: 0, quantity: 1 };
    expect(await request(preview, one)).toMatchObject({
      preview: true, subtotal: '100.00', taxTotal: '18.00', grandTotal: '118.00',
    });
    await request(preview, { ...one, quantity: 3 }, undefined, 400);
    await request(preview, { ...one, lineIndex: 1 }, undefined, 400);
    token = other.token;
    await request(preview, one, undefined, 404);
    token = cashier.token;
    expect(await request(pos + 'receipts/' + product.receiptNumber)).toEqual(product);
    expect(await request('accounting/journal-entries?companyId=default-company')).toHaveLength(journals.length);
    expect((await request('inventory/balances' + filter))[0].quantityOnHand).toBe('1.0000');
    const ledger = await request('inventory/kardex' + filter);
    expect(ledger.filter((m: { movementType: string }) => m.movementType === 'SALE_DISPATCH')).toHaveLength(1);
    expect(await request(turn)).toMatchObject({ status: 'CLOSED', differenceDop: '-2.0000' });
    await request(checkout, sale, randomUUID(), 400);
    expect(await request(checkout, sale, key)).toEqual(a);
    const next = await request(pos + 'sessions/open', opening);
    expect(next.id).not.toBe(session.id);
    const db = app.get(DatabaseService);
    const company = await db.resolveCompanyId();
    const companies = db.repositories!.companies;
    await companies.update(company, { legalName: 'Empresa QA', taxId: '101001577', electronicInvoicingEnabled: false });
    const fiscal = { ...cart, heldCartId: undefined, sessionId: next.id, items: [{ ...line, quantity: '1' }],
      amountTendered: '118', fiscalKind: 'CONSUMPTION' };
    const fiscalKey = randomUUID();
    await request(checkout, fiscal, fiscalKey, 409);
    expect((await request('inventory/balances' + filter))[0].quantityOnHand).toBe('1.0000');
    for (const documentType of ['B02', 'E31']) {
      await request('fiscal/sequences', { companyId, documentType, startNumber: 1, endNumber: 10, expiresAt: '2099-12-31' });
    }
    const [firstSale, replay] = await Promise.all([request(checkout, fiscal, fiscalKey), request(checkout, fiscal, fiscalKey)]);
    expect(replay).toEqual(firstSale);
    expect(firstSale.fiscalNumber).toBe('B0200000001');
    await companies.update(company, { legalName: 'Empresa QA nueva', electronicInvoicingEnabled: true });
    expect(await request('sales/invoices/' + firstSale.invoiceId)).toMatchObject({
      emitterLegalName: 'Empresa QA', emitterRnc: '101001577', eNcf: firstSale.fiscalNumber,
    });
    const service = await request('items', { companyId, name: 'Entrega', sku: 'QA-R', itemType: 'SERVICE',
      unitPrice: '100', taxCategory: 'STANDARD' });
    const credit = { ...fiscal, customerId: customer.id, fiscalKind: 'CREDIT', items: [{
      itemId: service.id, name: service.name, sku: service.sku, quantity: '1', unitPrice: '100', taxRatePercent: '18',
      priceIncludesTax: service.priceIncludesTax,
    }], amountTendered: service.priceIncludesTax ? '100' : '118' };
    const [electronic, manual] = await Promise.all([
      request(checkout, credit, randomUUID()),
      request('sales/invoices', { companyId, customerId: customer.id, documentType: 'E31',
        lines: [{ name: 'Servicio QA', itemType: 'SERVICE', quantity: '1', unitPrice: '100', taxCategory: 'STANDARD' }] }),
    ]);
    expect(manual.emitterLegalName).toBe('Empresa QA nueva');
    expect(manual.emitterRnc).toBe('101001577');
    expect([electronic.fiscalNumber, manual.eNcf].sort()).toEqual(['E310000000001', 'E310000000002']);
    expect(await request('sales/invoices/' + electronic.invoiceId)).toMatchObject({ status: 'ISSUED_PENDING_DGII' });
    await app.close();
    app = await start();
    expect(await request(checkout, fiscal, fiscalKey)).toEqual(firstSale);
    expect(await request(pos + 'receipts/' + electronic.receiptNumber)).toEqual(electronic);
  } finally {
    await app.close();
  }
}, 30000);
