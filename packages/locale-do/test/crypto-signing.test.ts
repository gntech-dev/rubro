import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decryptCertificatePayload,
  encryptCertificatePayload,
  signEcfXml,
  verifyEcfXmlSignature,
} from '../src/server.js';
import { buildEcfXml } from '../src/index.js';

describe('@rubro/locale-do/server crypto & XMLDSig', () => {
  it('encrypts and decrypts certificate payloads using AES-256-GCM', () => {
    const masterKeyHex = randomBytes(32).toString('hex');
    const fakePfx = Buffer.from('SYNTHETIC_PFX_PAYLOAD_FOR_UNIT_TESTS');

    const encrypted = encryptCertificatePayload(fakePfx, masterKeyHex);
    expect(encrypted.ivHex).toHaveLength(24);
    expect(encrypted.authTagHex).toHaveLength(32);
    expect(encrypted.fingerprintSha256).toHaveLength(64);
    expect(encrypted.ciphertextBase64).not.toBe(fakePfx.toString('base64'));

    const decrypted = decryptCertificatePayload(encrypted, masterKeyHex);
    expect(decrypted.toString('utf8')).toBe('SYNTHETIC_PFX_PAYLOAD_FOR_UNIT_TESTS');

    // Tampered authTag must fail authentication
    expect(() =>
      decryptCertificatePayload(
        {
          ...encrypted,
          authTagHex: '00'.repeat(16),
        },
        masterKeyHex,
      ),
    ).toThrow();
  });

  it('signs e-CF XML with RSA-SHA256 XMLDSig and detects tampering', () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const xml = buildEcfXml({
      ecfType: '32',
      eNcf: 'E320000000001',
      issueDate: new Date('2026-12-29T15:00:00Z'),
      currency: 'DOP',
      emitter: { taxId: '101001577', legalName: 'Emisor SRL' },
      items: [
        {
          lineNumber: 1,
          name: 'Café Molido 1lb',
          itemType: 'PRODUCT',
          quantity: '1',
          unitPrice: '250.0000',
          taxCategory: 'REDUCED',
          taxRatePercent: '16',
          taxableAmount: '250.00',
          taxAmount: '40.00',
        },
      ],
      taxableBase18: '0.00',
      taxableBase16: '250.00',
      exemptAmount: '0.00',
      itbis18: '0.00',
      itbis16: '40.00',
      totalItbis: '40.00',
      totalAmount: '290.00',
    });

    const signed = signEcfXml({ xml, privateKeyPem: privateKey });
    expect(signed.securityCode).toHaveLength(6);
    expect(signed.signedXml).toContain('<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">');

    const validCheck = verifyEcfXmlSignature(signed.signedXml, publicKey);
    expect(validCheck.valid).toBe(true);

    const tamperedXml = signed.signedXml.replace('<MontoTotal>290.00</MontoTotal>', '<MontoTotal>29.00</MontoTotal>');
    const tamperedCheck = verifyEcfXmlSignature(tamperedXml, publicKey);
    expect(tamperedCheck.valid).toBe(false);
  });
});
