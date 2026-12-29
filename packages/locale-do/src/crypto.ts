import { createCipheriv, createDecipheriv, createHash, createSign, createVerify, randomBytes } from 'node:crypto';

export interface EncryptedPayload {
  ciphertextBase64: string;
  ivHex: string;
  authTagHex: string;
  fingerprintSha256: string;
}

function parseMasterKey(masterKeyHex: string): Buffer {
  const clean = masterKeyHex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error(
      'La clave maestra CERT_ENCRYPTION_KEY debe ser una cadena hexadecimal de 64 caracteres (32 bytes para AES-256-GCM).',
    );
  }
  return Buffer.from(clean, 'hex');
}

/**
 * Cifra en reposo certificados digitales (.p12/.pfx) o contraseñas con AES-256-GCM.
 */
export function encryptCertificatePayload(plaintext: Buffer, masterKeyHex: string): EncryptedPayload {
  const key = parseMasterKey(masterKeyHex);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const fingerprintSha256 = createHash('sha256').update(plaintext).digest('hex');

  return {
    ciphertextBase64: ciphertext.toString('base64'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    fingerprintSha256,
  };
}

/**
 * Descifra en memoria un certificado digital cifrado previamente con AES-256-GCM.
 */
export function decryptCertificatePayload(encrypted: EncryptedPayload, masterKeyHex: string): Buffer {
  const key = parseMasterKey(masterKeyHex);
  const iv = Buffer.from(encrypted.ivHex, 'hex');
  const authTag = Buffer.from(encrypted.authTagHex, 'hex');
  const ciphertext = Buffer.from(encrypted.ciphertextBase64, 'base64');

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export interface SignEcfXmlInput {
  xml: string;
  privateKeyPem: string;
  certificatePem?: string;
}

export interface SignEcfXmlResult {
  signedXml: string;
  securityCode: string;
  digestValue: string;
  signatureValue: string;
}

function stripXmlSignature(xml: string): string {
  return xml.replace(/<Signature\b[^>]*>[\s\S]*?<\/Signature>/, '');
}

function extractCertificateBase64(pem: string): string {
  return pem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');
}

function canonicalizeSimpleXml(xml: string): string {
  return xml.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
}

/**
 * Firma un XML e-CF utilizando XMLDSig Enveloped Signature (RSA-SHA256)
 * y extrae el Código de Seguridad oficial de 6 caracteres del SignatureValue.
 */
export function signEcfXml(input: SignEcfXmlInput): SignEcfXmlResult {
  if (!input.xml.includes('</ECF>')) {
    throw new Error('El XML proporcionado no contiene la etiqueta de cierre </ECF>.');
  }

  const unsignedXml = canonicalizeSimpleXml(stripXmlSignature(input.xml));
  const digestValue = createHash('sha256').update(unsignedXml, 'utf8').digest('base64');

  const signedInfoXml = [
    '<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">',
    '<CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>',
    '<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>',
    '<Reference URI="">',
    '<Transforms>',
    '<Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>',
    '</Transforms>',
    '<DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>',
    `<DigestValue>${digestValue}</DigestValue>`,
    '</Reference>',
    '</SignedInfo>',
  ].join('');

  const signer = createSign('RSA-SHA256');
  signer.update(signedInfoXml, 'utf8');
  signer.end();
  const signatureValue = signer.sign(input.privateKeyPem, 'base64');

  const keyInfoXml = input.certificatePem
    ? `<KeyInfo><X509Data><X509Certificate>${extractCertificateBase64(
        input.certificatePem,
      )}</X509Certificate></X509Data></KeyInfo>`
    : '';

  const signatureBlock = [
    '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">',
    signedInfoXml,
    `<SignatureValue>${signatureValue}</SignatureValue>`,
    keyInfoXml,
    '</Signature>',
  ]
    .filter(Boolean)
    .join('');

  const signedXml = unsignedXml.replace('</ECF>', `${signatureBlock}</ECF>`);
  const securityCode = signatureValue.slice(0, 6);

  return {
    signedXml,
    securityCode,
    digestValue,
    signatureValue,
  };
}

/**
 * Verifica la integridad del digest y la firma RSA-SHA256 de un XML e-CF firmado.
 */
export function verifyEcfXmlSignature(
  signedXml: string,
  publicKeyPemOverride?: string,
): { valid: boolean; reason?: string } {
  const sigMatch = /<Signature\b[^>]*>([\s\S]*?)<\/Signature>/.exec(signedXml);
  if (!sigMatch) {
    return { valid: false, reason: 'El documento XML no contiene un bloque <Signature>.' };
  }

  const signatureContent = sigMatch[1]!;
  const signedInfoMatch = /(<SignedInfo\b[^>]*>[\s\S]*?<\/SignedInfo>)/.exec(signatureContent);
  const digestMatch = /<DigestValue>([\s\S]*?)<\/DigestValue>/.exec(signatureContent);
  const sigValueMatch = /<SignatureValue>([\s\S]*?)<\/SignatureValue>/.exec(signatureContent);

  if (!signedInfoMatch || !digestMatch || !sigValueMatch) {
    return { valid: false, reason: 'El bloque <Signature> está incompleto.' };
  }

  const unsignedXml = canonicalizeSimpleXml(stripXmlSignature(signedXml));
  const computedDigest = createHash('sha256').update(unsignedXml, 'utf8').digest('base64');
  const embeddedDigest = digestMatch[1]!.trim();

  if (computedDigest !== embeddedDigest) {
    return { valid: false, reason: 'El digest del XML no coincide (documento alterado).' };
  }

  let verifyKeyPem = publicKeyPemOverride;
  if (!verifyKeyPem) {
    const certMatch = /<X509Certificate>([\s\S]*?)<\/X509Certificate>/.exec(signatureContent);
    if (!certMatch) {
      return { valid: false, reason: 'No se encontró <X509Certificate> ni llave pública para verificar.' };
    }
    const base64Cert = certMatch[1]!.replace(/\s+/g, '');
    const lines = base64Cert.match(/.{1,64}/g)?.join('\n') ?? base64Cert;
    verifyKeyPem = `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----\n`;
  }

  const verifier = createVerify('RSA-SHA256');
  verifier.update(signedInfoMatch[1]!, 'utf8');
  verifier.end();

  const isValid = verifier.verify(verifyKeyPem, sigValueMatch[1]!.trim(), 'base64');
  return isValid ? { valid: true } : { valid: false, reason: 'La firma RSA-SHA256 no es válida.' };
}
