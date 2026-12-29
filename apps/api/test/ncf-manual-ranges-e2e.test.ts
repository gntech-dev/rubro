import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api manual NCF series B ranges (DGII e-CF grace period)', () => {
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

  it('registers manual B01/B02/B04 ranges, prevents overlaps, issues B01/B02/B04, renders PDF, and includes B01 in 607', async () => {
    const companyId = 'cmp-ncf-grace';

    // 1. Register manual B01 range via full NCF strings continuing from B0100000012
    const b01SeqRes = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/sequences',
      payload: {
        companyId,
        startNcf: 'B0100000010',
        endNcf: 'B0100000020',
        currentNumber: 12,
        authorizationNumber: 'DGII-GRACE-2026-01',
        alertThreshold: 5,
        expiresAt: '2027-12-31',
      },
    });
    expect(b01SeqRes.statusCode).toBe(201);
    const b01Seq = b01SeqRes.json();
    expect(b01Seq.series).toBe('B');
    expect(b01Seq.isElectronic).toBe(false);
    expect(b01Seq.nextFormatted).toBe('B0100000013');
    expect(b01Seq.remainingCount).toBe(8);

    // 2. Reject overlapping B01 range
    const overlapRes = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/sequences',
      payload: {
        companyId,
        documentType: 'B01',
        startNumber: 15,
        endNumber: 30,
        expiresAt: '2027-12-31',
      },
    });
    expect(overlapRes.statusCode).toBe(400);

    // 3. Extend range with PATCH
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/v1/fiscal/sequences/${b01Seq.id}`,
      payload: { endNumber: 25, alertThreshold: 10 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().endFormatted).toBe('B0100000025');
    expect(patchRes.json().remainingCount).toBe(13);

    // 4. Register B02 and B04 ranges numerically
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/fiscal/sequences',
          payload: {
            companyId,
            documentType: 'B02',
            startNumber: 1,
            endNumber: 50,
            expiresAt: '2027-12-31',
          },
        })
      ).statusCode,
    ).toBe(201);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/fiscal/sequences',
          payload: {
            companyId,
            documentType: 'B04',
            startNumber: 1,
            endNumber: 20,
            expiresAt: '2027-12-31',
          },
        })
      ).statusCode,
    ).toBe(201);

    // 5. Create customer with valid RNC and issue B01 + B02 invoices
    const customer = (
      await app.inject({
        method: 'POST',
        url: '/v1/customers',
        payload: {
          companyId,
          legalName: 'Ferretería Central SRL',
          taxId: '101001577',
          fiscalClassification: 'CREDITO_FISCAL',
        },
      })
    ).json();

    const invB01Res = await app.inject({
      method: 'POST',
      url: '/v1/sales/invoices',
      payload: {
        companyId,
        customerId: customer.id,
        documentType: 'B01',
        lines: [{ name: 'Asesoría técnica', quantity: '1', unitPrice: '10000.00', taxCategory: 'STANDARD' }],
      },
    });
    expect(invB01Res.statusCode).toBe(201);
    const invB01 = invB01Res.json();
    expect(invB01.eNcf).toBe('B0100000013');
    expect(invB01.isElectronic).toBe(false);
    expect(invB01.status).toBe('ACCEPTED');
    expect(invB01.sequenceExpiresAt).toBe('2027-12-31');

    const invB02Res = await app.inject({
      method: 'POST',
      url: '/v1/sales/invoices',
      payload: {
        companyId,
        documentType: 'B02',
        lines: [{ name: 'Venta mostrador', quantity: '2', unitPrice: '500.00', taxCategory: 'STANDARD' }],
      },
    });
    expect(invB02Res.statusCode).toBe(201);
    expect(invB02Res.json().eNcf).toBe('B0200000001');

    // 6. Download PDF for traditional B01 invoice (must not crash without QR URL)
    const pdfRes = await app.inject({
      method: 'GET',
      url: `/v1/sales/invoices/${invB01.id}/pdf`,
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.rawPayload.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 7. Issue credit note against B01 -> must automatically allocate B04
    const cnRes = await app.inject({
      method: 'POST',
      url: `/v1/sales/invoices/${invB01.id}/credit-note`,
      payload: { modificationCode: '1', reason: 'Anulación de factura de prueba' },
    });
    expect(cnRes.statusCode).toBe(201);
    expect(cnRes.json().documentType).toBe('B04');
    expect(cnRes.json().eNcf).toBe('B0400000001');
    expect(cnRes.json().isElectronic).toBe(false);

    // 8. Verify series B invoices are included in DGII Format 607 automatically
    const period = invB01.issueDate.slice(0, 7).replace('-', '');
    const r607 = (
      await app.inject({
        method: 'GET',
        url: `/v1/fiscal/reports/607?companyId=${companyId}&period=${period}`,
      })
    ).json();
    expect(r607.recordCount).toBe(3); // B01 + B02 + B04
    expect(r607.excludedEcfCount).toBe(0);
  });
});
