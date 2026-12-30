import { describe, expect, it } from 'vitest';
import { decodeDgiiRegistryBuffer, parseDgiiTaxpayerRegistry } from '../src/index.js';

describe('parseDgiiTaxpayerRegistry', () => {
  it('parses pipe-delimited DGII TXT format (11 columns)', () => {
    const sample = [
      '101000001|RUBRO DEMO SRL|RUBRO|SERVICIOS DE SOFTWARE|||||01/01/2020|ACTIVO|NORMAL',
      '130123456|EMPRESA SUSPENDIDA EIRL||COMERCIO|||||15/06/2018|SUSPENDIDO|RST',
      'INVALID|SHOULD SKIP|||||||||',
    ].join('\n');

    const result = parseDgiiTaxpayerRegistry(sample);
    expect(result.format).toBe('TXT_PIPE');
    expect(result.skipped).toBe(1);
    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toMatchObject({
      taxId: '101000001',
      legalName: 'RUBRO DEMO SRL',
      commercialName: 'RUBRO',
      economicActivity: 'SERVICIOS DE SOFTWARE',
      registrationDate: '01/01/2020',
      status: 'ACTIVO',
      paymentRegime: 'NORMAL',
    });
    expect(result.records[1]?.status).toBe('SUSPENDIDO');
    expect(result.records[1]?.paymentRegime).toBe('RST');
  });

  it('filters to ACTIVO taxpayers only when activeOnly is true', () => {
    const sample = [
      '101000001|ACTIVA SRL||COMERCIO|||||01/01/2020|ACTIVO|NORMAL',
      '130123456|SUSPENDIDA EIRL||COMERCIO|||||15/06/2018|SUSPENDIDO|RST',
      '131234567|BAJA SA||COMERCIO|||||10/01/2015|DADO DE BAJA|NORMAL',
    ].join('\n');

    const result = parseDgiiTaxpayerRegistry(sample, { activeOnly: true });
    expect(result.records).toHaveLength(1);
    expect(result.records[0]?.taxId).toBe('101000001');
    expect(result.skipped).toBe(2);
  });

  it('decodes Windows-1252 / Latin-1 Spanish characters without corruption', () => {
    // "COMPAÑÍA DE CONSTRUCCIÓN Y DISEÑO" en bytes Windows-1252/ISO-8859-1
    const latin1Line = Buffer.from(
      '101001577|COMPA\xD1\xCDA DE CONSTRUCCI\xD3N Y DISE\xD1O||COMERCIO|||||01/01/2020|ACTIVO|NORMAL',
      'latin1',
    );
    const decoded = decodeDgiiRegistryBuffer(latin1Line);
    expect(decoded).toContain('COMPAÑÍA DE CONSTRUCCIÓN Y DISEÑO');
    expect(decoded).not.toContain('\uFFFD');
  });

  it('parses DGII CSV format with header and quoted fields', () => {
    const sample = [
      'RNC,NOMBRE/RAZON SOCIAL,NOMBRE COMERCIAL,CATEGORIA,FECHA DE CONSTITUCION,ESTADO,REGIMEN DE PAGO',
      '"101-55555-2","INVERSIONES DEL CARIBE, S.R.L.","CARIBE STORE","VENTA AL POR MENOR","10/03/2021","ACTIVO","NORMAL"',
      '00112345678,JUAN PEREZ,,PROFESIONAL LIBERAL,05/08/2019,DADO DE BAJA,RST',
    ].join('\n');

    const result = parseDgiiTaxpayerRegistry(sample);
    expect(result.format).toBe('CSV');
    expect(result.skipped).toBe(1);
    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toMatchObject({
      taxId: '101555552',
      legalName: 'INVERSIONES DEL CARIBE, S.R.L.',
      commercialName: 'CARIBE STORE',
      status: 'ACTIVO',
      paymentRegime: 'NORMAL',
    });
    expect(result.records[1]?.taxId).toBe('00112345678');
    expect(result.records[1]?.status).toBe('DADO DE BAJA');
  });
});
