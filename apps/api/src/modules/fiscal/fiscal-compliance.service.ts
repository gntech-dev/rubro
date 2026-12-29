import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { formatFiscalSequenceNumber, type AllocatableDocumentType } from '@rubro/database';
import { encryptCertificatePayload } from '@rubro/locale-do/server';
import { createFiscalSequenceSchema, uploadCertificateSchema } from '@rubro/shared';
import {
  Phase1StoreService,
  type FiscalSequenceRecord,
  type StoredCertificateRecord,
} from '../store/phase1-store.service';

export type PublicCertificateView = Omit<
  StoredCertificateRecord,
  | 'encryptedPfx'
  | 'ivHex'
  | 'authTagHex'
  | 'encryptedPassphrase'
  | 'passphraseIvHex'
  | 'passphraseAuthTagHex'
>;

function resolveMasterKeyHex(): string {
  const configured = process.env.CERT_ENCRYPTION_KEY;
  if (configured && /^[0-9a-fA-F]{64}$/.test(configured.trim())) {
    return configured.trim();
  }
  // Clave determinística exclusivamente para desarrollo/tests locales si no existe env.
  return createHash('sha256').update('rubro-dev-ephemeral-cert-key').digest('hex');
}

@Injectable()
export class FiscalComplianceService {
  constructor(@Inject(Phase1StoreService) private readonly store: Phase1StoreService) {}

  uploadCertificate(payload: unknown): PublicCertificateView {
    const parsed = uploadCertificateSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de certificado inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const masterKeyHex = resolveMasterKeyHex();
    const pfxBuffer = Buffer.from(data.certificateBase64, 'base64');
    const encryptedPfx = encryptCertificatePayload(pfxBuffer, masterKeyHex);
    const encryptedPassphrase = encryptCertificatePayload(
      Buffer.from(data.passphrase, 'utf8'),
      masterKeyHex,
    );

    const record: StoredCertificateRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      alias: data.alias,
      subjectCn: data.subjectCn,
      encryptedPfx: encryptedPfx.ciphertextBase64,
      ivHex: encryptedPfx.ivHex,
      authTagHex: encryptedPfx.authTagHex,
      encryptedPassphrase: encryptedPassphrase.ciphertextBase64,
      passphraseIvHex: encryptedPassphrase.ivHex,
      passphraseAuthTagHex: encryptedPassphrase.authTagHex,
      fingerprintSha256: encryptedPfx.fingerprintSha256,
      validFrom: data.validFrom,
      validTo: data.validTo,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    this.store.certificates.set(record.id, record);
    return this.toPublicCertificate(record);
  }

  listCertificates(companyId?: string): PublicCertificateView[] {
    const all = Array.from(this.store.certificates.values());
    const filtered = companyId ? all.filter((c) => c.companyId === companyId) : all;
    return filtered.map((c) => this.toPublicCertificate(c));
  }

  createSequence(payload: unknown): FiscalSequenceRecord {
    const parsed = createFiscalSequenceSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Secuencia fiscal inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const now = new Date().toISOString();
    const record: FiscalSequenceRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      documentType: data.documentType,
      startNumber: data.startNumber,
      endNumber: data.endNumber,
      currentNumber: 0,
      expiresAt: data.expiresAt,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.store.sequences.set(record.id, record);
    return record;
  }

  listSequences(companyId?: string): FiscalSequenceRecord[] {
    const all = Array.from(this.store.sequences.values());
    return companyId ? all.filter((s) => s.companyId === companyId) : all;
  }

  allocateNextById(sequenceId: string, now: Date = new Date()) {
    const sequence = this.store.sequences.get(sequenceId);
    if (!sequence) {
      throw new NotFoundException(`Secuencia fiscal ${sequenceId} no encontrada.`);
    }
    return this.consumeSequence(sequence, now);
  }

  allocateNextForCompany(
    companyId: string,
    documentType: AllocatableDocumentType,
    now: Date = new Date(),
  ) {
    const todayIso = now.toISOString().slice(0, 10);
    const candidate = Array.from(this.store.sequences.values())
      .filter(
        (seq) =>
          seq.companyId === companyId &&
          seq.documentType === documentType &&
          seq.isActive &&
          seq.expiresAt >= todayIso,
      )
      .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];

    if (!candidate) {
      throw new BadRequestException(
        `No existe una secuencia fiscal activa y vigente para ${documentType}. Cree una secuencia en /v1/fiscal/sequences antes de facturar.`,
      );
    }

    return this.consumeSequence(candidate, now);
  }

  private consumeSequence(sequence: FiscalSequenceRecord, now: Date) {
    const todayIso = now.toISOString().slice(0, 10);
    if (!sequence.isActive || sequence.expiresAt < todayIso) {
      throw new BadRequestException(`La secuencia ${sequence.id} está inactiva o vencida.`);
    }

    const nextNumber =
      sequence.currentNumber === 0 ? sequence.startNumber : sequence.currentNumber + 1;
    if (nextNumber > sequence.endNumber) {
      throw new BadRequestException(`La secuencia ${sequence.documentType} está agotada.`);
    }

    sequence.currentNumber = nextNumber;
    sequence.updatedAt = now.toISOString();

    return {
      sequenceId: sequence.id,
      documentType: sequence.documentType,
      sequenceNumber: nextNumber,
      formattedNumber: formatFiscalSequenceNumber(sequence.documentType, nextNumber),
      expiresAt: sequence.expiresAt,
    };
  }

  private toPublicCertificate(record: StoredCertificateRecord): PublicCertificateView {
    return {
      id: record.id,
      companyId: record.companyId,
      alias: record.alias,
      subjectCn: record.subjectCn,
      fingerprintSha256: record.fingerprintSha256,
      validFrom: record.validFrom,
      validTo: record.validTo,
      isActive: record.isActive,
      createdAt: record.createdAt,
    };
  }
}
