import { describe, expect, it } from 'vitest';
import { DgiiEcfClient } from '../src/dgii-client.js';
import { buildDgiiQrUrl, buildEcfXml } from '../src/ecf-xml.js';

describe('e-CF XML Builder & DGII QR URL', () => {
  const issueDate = new Date('2026-12-29T15:00:00Z');

  it('builds a valid E31 XML with buyer, items, and totals', () => {
    const xml = buildEcfXml({
      ecfType: '31',
      eNcf: 'E310000000001',
      sequenceExpirationDate: new Date('2027-12-31T23:59:59Z'),
      issueDate,
      currency: 'DOP',
      emitter: {
        taxId: '1-01-00157-7',
        legalName: 'Rubro Demo SRL',
        address: 'Av. Winston Churchill 100, Santo Domingo',
      },
      buyer: {
        taxId: '1-01-00157-7',
        legalName: 'Cliente & Asociados SRL',
      },
      items: [
        {
          lineNumber: 1,
          name: 'Taladro Percutor',
          itemType: 'PRODUCT',
          quantity: '2',
          unitPrice: '1000.0000',
          taxCategory: 'STANDARD',
          taxRatePercent: '18',
          taxableAmount: '2000.00',
          taxAmount: '360.00',
        },
      ],
      taxableBase18: '2000.00',
      taxableBase16: '0.00',
      exemptAmount: '0.00',
      itbis18: '360.00',
      itbis16: '0.00',
      totalItbis: '360.00',
      totalAmount: '2360.00',
    });

    expect(xml).toContain('<TipoeCF>31</TipoeCF>');
    expect(xml).toContain('<eNCF>E310000000001</eNCF>');
    expect(xml).toContain('<RazonSocialComprador>Cliente &amp; Asociados SRL</RazonSocialComprador>');
    expect(xml).toContain('<TotalITBIS>360.00</TotalITBIS>');
    expect(xml).toContain('<MontoTotal>2360.00</MontoTotal>');
    expect(xml).toContain('<FechaEmision>29-12-2026</FechaEmision>');
  });

  it('requires buyer on E31 and reference on E34', () => {
    expect(() =>
      buildEcfXml({
        ecfType: '31',
        eNcf: 'E310000000002',
        issueDate,
        currency: 'DOP',
        emitter: { taxId: '101001577', legalName: 'Emisor' },
        items: [
          {
            lineNumber: 1,
            name: 'Item',
            itemType: 'SERVICE',
            quantity: '1',
            unitPrice: '100',
            taxCategory: 'EXEMPT',
            taxRatePercent: '0',
            taxableAmount: '100',
            taxAmount: '0',
          },
        ],
        taxableBase18: '0',
        taxableBase16: '0',
        exemptAmount: '100',
        itbis18: '0',
        itbis16: '0',
        totalItbis: '0',
        totalAmount: '100',
      }),
    ).toThrow();

    const e34Xml = buildEcfXml({
      ecfType: '34',
      eNcf: 'E340000000001',
      issueDate,
      currency: 'DOP',
      emitter: { taxId: '101001577', legalName: 'Emisor' },
      buyer: { taxId: '40220289736', legalName: 'Consumidor' },
      reference: {
        modifiedEcfNumber: 'E310000000001',
        modifiedIssueDate: issueDate,
        modificationCode: '1',
        reason: 'Devolución total de mercancía',
      },
      items: [
        {
          lineNumber: 1,
          name: 'Taladro Percutor',
          itemType: 'PRODUCT',
          quantity: '1',
          unitPrice: '1000',
          taxCategory: 'STANDARD',
          taxRatePercent: '18',
          taxableAmount: '1000',
          taxAmount: '180',
        },
      ],
      taxableBase18: '1000',
      taxableBase16: '0',
      exemptAmount: '0',
      itbis18: '180',
      itbis16: '0',
      totalItbis: '180',
      totalAmount: '1180',
    });

    expect(e34Xml).toContain('<InformacionReferencia>');
    expect(e34Xml).toContain('<NCFModificado>E310000000001</NCFModificado>');
  });

  it('builds official DGII QR URLs and supports dry-run client flow', async () => {
    const qrUrl = buildDgiiQrUrl({
      environment: 'precert',
      emitterRnc: '1-01-00157-7',
      buyerTaxId: '402-2028973-6',
      eNcf: 'E310000000001',
      issueDate,
      grandTotal: '2360.00',
      signatureDateTime: issueDate,
      securityCode: 'Ab12Cd',
    });

    expect(qrUrl).toContain('https://ecf.dgii.gov.do/testecf/ConsultaTimbre?');
    expect(qrUrl).toContain('RncEmisor=101001577');
    expect(qrUrl).toContain('ENCF=E310000000001');
    expect(qrUrl).toContain('CodigoSeguridad=Ab12Cd');

    const client = new DgiiEcfClient({ environment: 'precert', dryRun: true });
    const seed = await client.requestSeed();
    const auth = await client.authenticateWithSignedSeed(seed);
    const submit = await client.submitEcf({
      token: auth.token,
      signedXml: '<ECF/>',
      fileName: '101001577E310000000001.xml',
    });
    const status = await client.getTrackStatus({ token: auth.token, trackId: submit.trackId });

    expect(status.estado).toBe('Aceptado');
    expect(status.secuenciaUtilizada).toBe(true);
  });
});
