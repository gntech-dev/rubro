import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api Phase 1 end-to-end flow', () => {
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

  it('runs customer -> catalog -> cert/sequences -> quote -> E31 -> PDF RI -> E34 credit note', async () => {
    // 1. Reject invalid RNC
    const badCustomer = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      payload: {
        legalName: 'Cliente Malo SRL',
        taxId: '1-01-00157-8',
        fiscalClassification: 'CREDITO_FISCAL',
        defaultEcfType: 'E31',
      },
    });
    expect(badCustomer.statusCode).toBe(400);

    // 2. Create valid customer
    const customerRes = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      payload: {
        companyId: 'cmp-demo',
        legalName: 'Ferretería Central SRL',
        taxId: '1-01-00157-7',
        fiscalClassification: 'CREDITO_FISCAL',
        defaultEcfType: 'E31',
        creditLimit: '100000.00',
        creditDays: 30,
      },
    });
    expect(customerRes.statusCode).toBe(201);
    const customer = customerRes.json();
    expect(customer.taxId).toBe('101001577');

    // 3. Create taxed product and exempt service
    const productRes = await app.inject({
      method: 'POST',
      url: '/v1/items',
      payload: {
        companyId: 'cmp-demo',
        sku: 'HRD-100',
        name: 'Taladro Percutor 1/2',
        itemType: 'PRODUCT',
        unitPrice: '5000.00',
        taxCategory: 'STANDARD',
      },
    });
    expect(productRes.statusCode).toBe(201);
    const product = productRes.json();

    const serviceRes = await app.inject({
      method: 'POST',
      url: '/v1/items',
      payload: {
        companyId: 'cmp-demo',
        sku: 'EDU-001',
        name: 'Capacitación Técnica',
        itemType: 'SERVICE',
        unitPrice: '1000.00',
        taxCategory: 'EXEMPT',
      },
    });
    expect(serviceRes.statusCode).toBe(201);

    // 4. Upload synthetic certificate and ensure secrets are never returned
    const certRes = await app.inject({
      method: 'POST',
      url: '/v1/fiscal/certificates',
      payload: {
        companyId: 'cmp-demo',
        alias: 'Certificado Pre-Certificación',
        subjectCn: 'RUBRO DEMO SRL',
        certificateBase64: Buffer.from('SYNTHETIC_TEST_CERT_BYTES_123456').toString('base64'),
        passphrase: 'super-secret-passphrase',
        validFrom: '2026-01-01',
        validTo: '2028-01-01',
      },
    });
    expect(certRes.statusCode).toBe(201);
    const certBody = certRes.json();
    expect(certBody.fingerprintSha256).toHaveLength(64);
    expect(certBody.encryptedPfx).toBeUndefined();
    expect(certBody.passphrase).toBeUndefined();

    // 5. Create E31 and E34 sequences
    for (const documentType of ['E31', 'E32', 'E34']) {
      const seqRes = await app.inject({
        method: 'POST',
        url: '/v1/fiscal/sequences',
        payload: {
          companyId: 'cmp-demo',
          documentType,
          startNumber: 1,
          endNumber: 500,
          expiresAt: '2027-12-31',
        },
      });
      expect(seqRes.statusCode).toBe(201);
    }

    // 6. Create quote and convert to E31 invoice
    const quoteRes = await app.inject({
      method: 'POST',
      url: '/v1/sales/quotes',
      payload: {
        companyId: 'cmp-demo',
        customerId: customer.id,
        currency: 'DOP',
        lines: [
          {
            itemId: product.id,
            name: product.name,
            itemType: 'PRODUCT',
            quantity: '2',
            unitPrice: '5000.00',
            taxCategory: 'STANDARD',
          },
          {
            name: 'Capacitación Técnica',
            itemType: 'SERVICE',
            quantity: '1',
            unitPrice: '1000.00',
            taxCategory: 'EXEMPT',
          },
        ],
      },
    });
    expect(quoteRes.statusCode).toBe(201);
    const quote = quoteRes.json();
    expect(quote.subtotal).toBe('11000.00');
    expect(quote.taxTotal).toBe('1800.00');
    expect(quote.grandTotal).toBe('12800.00');

    const invRes = await app.inject({
      method: 'POST',
      url: `/v1/sales/quotes/${quote.id}/convert-to-invoice`,
      payload: { documentType: 'E31' },
    });
    expect(invRes.statusCode).toBe(201);
    const invoice = invRes.json();
    expect(invoice.eNcf).toBe('E310000000001');
    expect(invoice.xml).toContain('<eNCF>E310000000001</eNCF>');
    expect(invoice.qrUrl).toContain('ConsultaTimbre?');
    expect(invoice.securityCode).toHaveLength(6);

    // 7. Download Representación Impresa PDF with embedded QR
    const pdfRes = await app.inject({
      method: 'GET',
      url: `/v1/sales/invoices/${invoice.id}/pdf`,
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers['content-type']).toBe('application/pdf');
    expect(pdfRes.rawPayload.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // 8. Issue E34 credit note referencing the E31 invoice
    const cnRes = await app.inject({
      method: 'POST',
      url: `/v1/sales/invoices/${invoice.id}/credit-note`,
      payload: {
        modificationCode: '1',
        reason: 'Anulación por devolución total',
      },
    });
    expect(cnRes.statusCode).toBe(201);
    const creditNote = cnRes.json();
    expect(creditNote.eNcf).toBe('E340000000001');
    expect(creditNote.referenceENcf).toBe('E310000000001');
    expect(creditNote.xml).toContain('<InformacionReferencia>');
    expect(creditNote.xml).toContain('<NCFModificado>E310000000001</NCFModificado>');
  });
});
