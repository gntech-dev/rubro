import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { Phase1StoreService } from '../src/modules/store/phase1-store.service';
import { Phase2StoreService } from '../src/modules/store/phase2-store.service';

describe('@rubro/api Phase 3 end-to-end flow', () => {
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

  it('runs treasury, USD FX diff, AR/AP aging, CSV/OFX recon, gateways, E41/E43, and DGII 606-609 + IT-1/IR-17', async () => {
    const companyId = 'cmp-p3';
    const period = '202606';

    // Seed sequences E31, E41, E43
    for (const documentType of ['E31', 'E41', 'E43'] as const) {
      const seqRes = await app.inject({
        method: 'POST',
        url: '/v1/fiscal/sequences',
        payload: {
          companyId,
          documentType,
          startNumber: 1,
          endNumber: 100,
          expiresAt: '2027-12-31',
        },
      });
      expect(seqRes.statusCode).toBe(201);
    }

    // 1. Treasury accounts (DOP bank, USD bank, petty cash)
    const bankDop = (
      await app.inject({
        method: 'POST',
        url: '/v1/payments/accounts',
        payload: {
          companyId,
          code: 'BPD-DOP',
          name: 'Banco Popular DOP',
          accountType: 'BANK',
          bankName: 'Banco Popular Dominicano',
          currency: 'DOP',
          openingBalance: '100000.00',
        },
      })
    ).json();
    const bankUsd = (
      await app.inject({
        method: 'POST',
        url: '/v1/payments/accounts',
        payload: {
          companyId,
          code: 'BHD-USD',
          name: 'Banco BHD USD',
          accountType: 'BANK',
          bankName: 'Banco BHD',
          currency: 'USD',
          openingBalance: '5000.00',
        },
      })
    ).json();
    const pettyCash = (
      await app.inject({
        method: 'POST',
        url: '/v1/payments/accounts',
        payload: {
          companyId,
          code: 'CAJA-01',
          name: 'Caja Chica Principal',
          accountType: 'PETTY_CASH',
          currency: 'DOP',
          openingBalance: '15000.00',
        },
      })
    ).json();
    expect(bankDop.id).toBeDefined();
    expect(bankUsd.id).toBeDefined();
    expect(pettyCash.id).toBeDefined();

    // 2. Seed an E31 invoice in USD at rate 60.00 and a supplier bill in DOP
    const phase1Store = app.get(Phase1StoreService);
    const phase2Store = app.get(Phase2StoreService);

    phase1Store.invoices.set('inv-usd-1', {
      id: 'inv-usd-1',
      companyId,
      customerId: 'cust-1',
      documentType: 'E31',
      eNcf: 'E310000000001',
      isElectronic: true,
      status: 'ISSUED_PENDING_DGII',
      currency: 'USD',
      exchangeRate: '60.0000',
      paymentType: '2',
      emitterRnc: '130123456',
      emitterLegalName: 'Rubro Demo SRL',
      buyerTaxId: '101010101',
      buyerLegalName: 'Cliente Corporativo SRL',
      lines: [],
      subtotal: '1000.0000',
      discountTotal: '0.0000',
      taxableBase18: '1000.0000',
      taxableBase16: '0.0000',
      exemptAmount: '0.0000',
      itbis18: '180.0000',
      itbis16: '0.0000',
      taxTotal: '180.0000',
      grandTotal: '1180.0000',
      securityCode: 'ABC123',
      qrUrl: 'https://ecf.dgii.gov.do/test',
      xml: '<ECF/>',
      issueDate: '2026-06-05T12:00:00Z',
      createdAt: '2026-06-05T12:00:00Z',
      updatedAt: '2026-06-05T12:00:00Z',
    });

    phase2Store.suppliers.set('sup-1', {
      id: 'sup-1',
      companyId,
      legalName: 'Distribuidora Nacional SRL',
      supplierType: 'FORMAL',
      taxId: '101010101',
      paymentTermsDays: 15,
      defaultItbisRetentionPercent: '0.0000',
      defaultIsrRetentionPercent: '0.0000',
      isActive: true,
      createdAt: '2026-06-01T00:00:00Z',
      updatedAt: '2026-06-01T00:00:00Z',
    });

    phase2Store.supplierBills.set('bill-1', {
      id: 'bill-1',
      companyId,
      supplierId: 'sup-1',
      vendorFiscalSequence: 'E310000000050',
      status: 'APPROVED_FOR_PAYMENT',
      matchStatus: 'MATCHED',
      matchIssues: [],
      currency: 'DOP',
      subtotal: '10000.0000',
      taxTotal: '1800.0000',
      itbisRetained: '0.0000',
      isrRetained: '0.0000',
      grandTotal: '11800.0000',
      netPayable: '11800.0000',
      lines: [],
      issueDate: '2026-06-01T12:00:00Z',
      createdAt: '2026-06-01T12:00:00Z',
    });

    // 3. Partial incoming USD payment at 61.50 (FX_GAIN on 500 USD = +750 DOP)
    const arPayRes = await app.inject({
      method: 'POST',
      url: '/v1/payments',
      payload: {
        companyId,
        treasuryAccountId: bankUsd.id,
        direction: 'INCOMING',
        counterpartyId: 'cust-1',
        method: 'BANK_TRANSFER_ACH',
        currency: 'USD',
        exchangeRate: '61.50',
        amount: '500.00',
        paymentDate: '2026-06-10',
        reference: 'ACH-USD-001',
        allocations: [
          { documentType: 'INVOICE', documentId: 'inv-usd-1', amountApplied: '500.00' },
        ],
      },
    });
    expect(arPayRes.statusCode).toBe(201);
    const arPay = arPayRes.json();
    expect(arPay.fxDifferenceDop).toBe('750.0000');

    // AR aging should show remaining 680 USD * 60 = 40800 DOP
    const arAging = (
      await app.inject({
        method: 'GET',
        url: `/v1/payments/aging/receivables?companyId=${companyId}&asOf=2026-06-30`,
      })
    ).json();
    expect(arAging.totalOpenDop).toBe('40800.0000');

    // 4. Full outgoing DOP payment to supplier bill
    const apPayRes = await app.inject({
      method: 'POST',
      url: '/v1/payments',
      payload: {
        companyId,
        treasuryAccountId: bankDop.id,
        direction: 'OUTGOING',
        counterpartyId: 'sup-1',
        method: 'BANK_TRANSFER_LBTR',
        currency: 'DOP',
        amount: '11800.00',
        paymentDate: '2026-06-12',
        reference: 'LBTR-500',
        allocations: [
          { documentType: 'SUPPLIER_BILL', documentId: 'bill-1', amountApplied: '11800.00' },
        ],
      },
    });
    expect(apPayRes.statusCode).toBe(201);
    expect(phase2Store.supplierBills.get('bill-1')?.status).toBe('PAID');

    const apAging = (
      await app.inject({
        method: 'GET',
        url: `/v1/payments/aging/payables?companyId=${companyId}&asOf=2026-06-30`,
      })
    ).json();
    expect(apAging.totalOpenDop).toBe('0.0000');

    // 5. Reconcile bank statement (CSV on BPD-DOP and OFX on BHD-USD)
    const csvRecon = (
      await app.inject({
        method: 'POST',
        url: '/v1/payments/reconciliation/import',
        payload: {
          companyId,
          treasuryAccountId: bankDop.id,
          format: 'CSV',
          periodLabel: '2026-06',
          content: 'fecha,referencia,descripcion,monto\n2026-06-12,LBTR-500,Pago Proveedor,-11800.00\n2026-06-13,COM-01,Cargo bancario,-150.00',
        },
      })
    ).json();
    expect(csvRecon.statement.matchedLines).toBe(1);
    expect(csvRecon.reconciliation.unmatchedStatementLines).toHaveLength(1);

    const ofxRecon = (
      await app.inject({
        method: 'POST',
        url: '/v1/payments/reconciliation/import',
        payload: {
          companyId,
          treasuryAccountId: bankUsd.id,
          format: 'OFX',
          periodLabel: '2026-06',
          content:
            '<OFX><STMTTRN><FITID>F1</FITID><DTPOSTED>20260610</DTPOSTED><TRNAMT>500.00</TRNAMT><REFNUM>ACH-USD-001</REFNUM><NAME>Cobro Cliente</NAME></STMTTRN></OFX>',
        },
      })
    ).json();
    expect(ofxRecon.statement.matchedLines).toBe(1);

    // 6. Payment gateway intents (AZUL and CARDNET)
    const azulRes = await app.inject({
      method: 'POST',
      url: '/v1/payments/gateways/intent',
      payload: {
        provider: 'AZUL',
        companyId,
        invoiceId: 'inv-usd-1',
        amount: '680.00',
        currency: 'USD',
        orderNumber: 'AZUL-ORD-1',
      },
    });
    expect(azulRes.statusCode).toBe(201);
    expect(azulRes.json().checkoutUrl).toContain('azul.com.do');

    const cardnetRes = await app.inject({
      method: 'POST',
      url: '/v1/payments/gateways/intent',
      payload: {
        provider: 'CARDNET',
        companyId,
        invoiceId: 'inv-usd-1',
        amount: '680.00',
        currency: 'USD',
        orderNumber: 'CN-ORD-1',
      },
    });
    expect(cardnetRes.statusCode).toBe(201);
    expect(cardnetRes.json().checkoutUrl).toContain('cardnet.com.do');

    // 7. Issue E41 (informal purchase with retentions) and E43 (minor expense)
    const e41 = (
      await app.inject({
        method: 'POST',
        url: '/v1/fiscal/special-ecf',
        payload: {
          companyId,
          documentType: 'E41',
          expenseType606: '02',
          vendorName: 'Técnico Independiente',
          vendorTaxId: '40212345678',
          issueDate: '2026-06-14',
          itbisRetentionPercent: '100',
          isrRetentionPercent: '10',
          lines: [{ description: 'Mantenimiento eléctrico', quantity: '1', unitCost: '5000.00', taxCategory: 'STANDARD' }],
        },
      })
    ).json();
    expect(e41.eNcf).toBe('E410000000001');
    expect(e41.itbisRetained).toBe('900.0000');
    expect(e41.isrRetained).toBe('500.0000');

    const e43 = (
      await app.inject({
        method: 'POST',
        url: '/v1/fiscal/special-ecf',
        payload: {
          companyId,
          documentType: 'E43',
          expenseType606: '05',
          vendorName: 'Peajes RD',
          issueDate: '2026-06-15',
          lines: [{ description: 'Peaje autopista', quantity: '1', unitCost: '400.00', taxCategory: 'EXEMPT' }],
        },
      })
    ).json();
    expect(e43.eNcf).toBe('E430000000001');

    // 8. Record 608 void and 609 foreign payment
    const voidRes = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/voids',
      payload: {
        companyId,
        documentType: 'E31',
        ncf: 'E310000000099',
        voidDate: '2026-06-18',
        voidReasonCode: '04',
      },
    });
    expect(voidRes.statusCode).toBe(201);

    const fpRes = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/foreign-payments',
      payload: {
        companyId,
        beneficiaryName: 'Cloud Infra Inc',
        countryIso3: 'USA',
        serviceType: 'Hosting',
        paymentDate: '2026-06-22',
        currency: 'USD',
        exchangeRate: '60.00',
        grossAmount: '1000.00',
        isrRetentionRatePercent: '27.00',
        e47Number: 'E470000000001',
      },
    });
    expect(fpRes.statusCode).toBe(201);
    expect(fpRes.json().isrRetainedDop).toBe('16200.0000');

    // 9. Verify DGII 606, 607, 608, 609 & IT-1 / IR-17 drafts
    const r606 = (
      await app.inject({ method: 'GET', url: `/v1/fiscal/reports/606?companyId=${companyId}&period=${period}` })
    ).json();
    expect(r606.recordCount).toBe(3); // bill-1 + E41 + E43
    expect(r606.totals.itbisRetainedTotal).toBe('900.00');
    expect(r606.totals.isrRetainedTotal).toBe('500.00');

    const r607 = (
      await app.inject({ method: 'GET', url: `/v1/fiscal/reports/607?companyId=${companyId}&period=${period}` })
    ).json();
    expect(r607.recordCount).toBe(0);
    expect(r607.excludedEcfCount).toBe(1);

    const r608 = (
      await app.inject({ method: 'GET', url: `/v1/fiscal/reports/608?companyId=${companyId}&period=${period}` })
    ).json();
    expect(r608.recordCount).toBe(1);

    const r609 = (
      await app.inject({ method: 'GET', url: `/v1/fiscal/reports/609?companyId=${companyId}&period=${period}` })
    ).json();
    expect(r609.recordCount).toBe(1);
    expect(r609.totals.isrRetainedDop).toBe('16200.00');

    const drafts = (
      await app.inject({
        method: 'GET',
        url: `/v1/fiscal/reports/tax-drafts?companyId=${companyId}&period=${period}`,
      })
    ).json();
    expect(drafts.it1.form).toBe('IT-1');
    expect(drafts.it1.itbisCollectedDop).toBe('10800.00'); // 180 USD * 60
    expect(drafts.ir17.form).toBe('IR-17');
    expect(drafts.ir17.totalIr17PayableDop).toBe('16700.00'); // 500 + 16200
  });
});
