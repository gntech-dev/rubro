import type { ElectronicInvoiceSubmissionResult } from '@rubro/fiscal-engine';
import { DgiiEcfClient } from '@rubro/locale-do';
import { signEcfXml, verifyEcfXmlSignature } from '@rubro/locale-do/server';
import type { EcfDispatchJobPayload } from '../queues.js';
import { buildEcfArchiveKey, type FiscalArchiveStore } from '../storage/s3-fiscal-archive.js';

export interface ProcessEcfDispatchOptions {
  archiveStore: FiscalArchiveStore;
  dgiiClient?: DgiiEcfClient;
  privateKeyPem?: string;
  certificatePem?: string;
  publicKeyPemForVerify?: string;
  dryRun?: boolean;
}

/**
 * Procesa el despacho de un comprobante fiscal electrónico (e-CF):
 * firma (o verifica) el XML, lo archiva en S3/MinIO (10 años) y lo envía a DGII.
 */
export async function processEcfDispatchJob(
  payload: EcfDispatchJobPayload,
  options: ProcessEcfDispatchOptions,
): Promise<ElectronicInvoiceSubmissionResult> {
  const issueDate = payload.issueDate ? new Date(payload.issueDate) : new Date();
  let finalXml = payload.signedXml ?? payload.unsignedXml ?? '';
  let securityCode = payload.securityCode;

  if (!finalXml) {
    return {
      accepted: false,
      statusMessage: 'El trabajo ecf-dispatch no contiene XML para firmar o enviar.',
    };
  }

  if (!payload.signedXml && options.privateKeyPem) {
    const signed = signEcfXml({
      xml: finalXml,
      privateKeyPem: options.privateKeyPem,
      certificatePem: options.certificatePem,
    });
    finalXml = signed.signedXml;
    securityCode = signed.securityCode;
  } else if (payload.signedXml) {
    const check = verifyEcfXmlSignature(finalXml, options.publicKeyPemForVerify);
    if (!check.valid) {
      return {
        accepted: false,
        statusMessage: `Firma XMLDSig inválida antes de enviar a DGII: ${check.reason ?? 'error'}`,
      };
    }
  }

  const objectKey = buildEcfArchiveKey({
    companyId: payload.companyId,
    eNcf: payload.eNcf,
    issueDate,
    suffix: 'xml',
  });

  await options.archiveStore.putObject({
    key: objectKey,
    body: finalXml,
    contentType: 'application/xml; charset=utf-8',
    metadata: {
      companyId: payload.companyId,
      eNcf: payload.eNcf,
      environment: payload.environment,
    },
  });

  const dgiiClient =
    options.dgiiClient ??
    new DgiiEcfClient({
      environment: payload.environment,
      dryRun: options.dryRun ?? process.env.DGII_DRY_RUN !== 'false',
    });

  const seed = await dgiiClient.requestSeed();
  const auth = await dgiiClient.authenticateWithSignedSeed(seed);
  const submit = await dgiiClient.submitEcf({
    token: auth.token,
    signedXml: finalXml,
    fileName: `${payload.eNcf}.xml`,
  });
  const trackStatus = await dgiiClient.getTrackStatus({
    token: auth.token,
    trackId: submit.trackId,
  });

  const accepted =
    trackStatus.estado === 'Aceptado' || trackStatus.estado === 'Aceptado Condicional';

  return {
    accepted,
    trackId: submit.trackId,
    ...(securityCode ? { securityCode } : {}),
    signedXmlObjectKey: objectKey,
    statusMessage: trackStatus.estado,
  };
}
