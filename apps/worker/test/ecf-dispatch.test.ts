import { generateKeyPairSync } from 'node:crypto';
import { buildEcfXml, DgiiEcfClient } from '@rubro/locale-do';
import { describe, expect, it } from 'vitest';
import { processEcfDispatchJob } from '../src/processors/ecf-dispatch.processor.js';
import { buildEcfArchiveKey, InMemoryFiscalArchiveStore } from '../src/storage/s3-fiscal-archive.js';

describe('@rubro/worker e-CF dispatch processor', () => {
  it('builds deterministic 10-year archive keys', () => {
    const key = buildEcfArchiveKey({
      companyId: 'cmp-1',
      eNcf: 'E310000000001',
      issueDate: new Date('2026-12-29T12:00:00Z'),
      suffix: 'xml',
    });
    expect(key).toBe('companies/cmp-1/ecf/2026/12/E310000000001.xml');
  });

  it('signs XML, archives it, and submits via DGII dry-run client', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const unsignedXml = buildEcfXml({
      ecfType: '31',
      eNcf: 'E310000000001',
      issueDate: new Date('2026-12-29T15:00:00Z'),
      currency: 'DOP',
      emitter: { taxId: '101001577', legalName: 'Emisor SRL' },
      buyer: { taxId: '40220289736', legalName: 'Comprador' },
      items: [
        {
          lineNumber: 1,
          name: 'Servicio',
          itemType: 'SERVICE',
          quantity: '1',
          unitPrice: '1000.0000',
          taxCategory: 'STANDARD',
          taxRatePercent: '18',
          taxableAmount: '1000.00',
          taxAmount: '180.00',
        },
      ],
      taxableBase18: '1000.00',
      taxableBase16: '0.00',
      exemptAmount: '0.00',
      itbis18: '180.00',
      itbis16: '0.00',
      totalItbis: '180.00',
      totalAmount: '1180.00',
    });

    const archiveStore = new InMemoryFiscalArchiveStore();
    const dgiiClient = new DgiiEcfClient({ environment: 'precert', dryRun: true });

    const result = await processEcfDispatchJob(
      {
        companyId: 'cmp-1',
        invoiceId: 'inv-1',
        eNcf: 'E310000000001',
        documentTypeCode: '31',
        environment: 'precert',
        issueDate: '2026-12-29T15:00:00Z',
        unsignedXml,
      },
      {
        archiveStore,
        dgiiClient,
        privateKeyPem: privateKey,
      },
    );

    expect(result.accepted).toBe(true);
    expect(result.securityCode).toHaveLength(6);
    expect(result.signedXmlObjectKey).toBe('companies/cmp-1/ecf/2026/12/E310000000001.xml');
    expect(archiveStore.objects.size).toBe(1);
    expect(String(archiveStore.objects.get(result.signedXmlObjectKey!)?.body)).toContain(
      '<Signature',
    );
  });
});
