import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { formatFiscalSequenceNumber, type AllocatableDocumentType } from '@rubro/database';
import { parseFiscalSequence } from '@rubro/locale-do';
import { encryptCertificatePayload } from '@rubro/locale-do/server';
import {
  createFiscalSequenceSchema,
  updateFiscalSequenceSchema,
  uploadCertificateSchema,
} from '@rubro/shared';
import { DatabaseService } from '../database/database.service';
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

export interface EnrichedFiscalSequenceView extends FiscalSequenceRecord {
  series: 'B' | 'E';
  isElectronic: boolean;
  startFormatted: string;
  endFormatted: string;
  nextFormatted: string | null;
  remainingCount: number;
  isLowStock: boolean;
}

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
  constructor(
    @Inject(Phase1StoreService) private readonly store: Phase1StoreService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async uploadCertificate(payload: unknown): Promise<PublicCertificateView> {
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

    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const row = await repos.digitalCertificates.create({
        companyId,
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
      });
      return {
        id: row.id,
        companyId: row.companyId,
        alias: row.alias,
        subjectCn: row.subjectCn,
        fingerprintSha256: row.fingerprintSha256,
        validFrom: row.validFrom,
        validTo: row.validTo,
        isActive: row.isActive,
        createdAt: row.createdAt.toISOString(),
      };
    }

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

  async listCertificates(companyId?: string): Promise<PublicCertificateView[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.digitalCertificates.listByCompany(resolvedCompanyId);
      return rows.map((row) => ({
        id: row.id,
        companyId: row.companyId,
        alias: row.alias,
        subjectCn: row.subjectCn,
        fingerprintSha256: row.fingerprintSha256,
        validFrom: row.validFrom,
        validTo: row.validTo,
        isActive: row.isActive,
        createdAt: row.createdAt.toISOString(),
      }));
    }

    const all = Array.from(this.store.certificates.values());
    const filtered = companyId ? all.filter((c) => c.companyId === companyId) : all;
    return filtered.map((c) => this.toPublicCertificate(c));
  }

  async createSequence(payload: unknown): Promise<EnrichedFiscalSequenceView> {
    const parsed = createFiscalSequenceSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Secuencia fiscal inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    let documentType = data.documentType;
    let startNumber = data.startNumber;
    let endNumber = data.endNumber;

    if (data.startNcf && data.endNcf) {
      const startParsed = parseFiscalSequence(data.startNcf);
      const endParsed = parseFiscalSequence(data.endNcf);
      if (!startParsed.valid || !endParsed.valid) {
        throw new BadRequestException('Rango startNcf/endNcf inválido.');
      }
      documentType =
        `${startParsed.series}${startParsed.documentTypeCode}` as AllocatableDocumentType;
      startNumber = startParsed.sequenceNumber;
      endNumber = endParsed.sequenceNumber;
    }

    if (!documentType || startNumber === undefined || endNumber === undefined) {
      throw new BadRequestException('Debe especificar el tipo y rango de comprobantes fiscales.');
    }

    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const existing = await repos.fiscalSequences.listByCompany(companyId);
      const overlap = existing.find(
        (seq) =>
          seq.documentType === documentType &&
          seq.isActive &&
          startNumber! <= seq.endNumber &&
          endNumber! >= seq.startNumber,
      );
      if (overlap) {
        throw new BadRequestException(
          `El rango ${formatFiscalSequenceNumber(documentType, startNumber)}–${formatFiscalSequenceNumber(documentType, endNumber)} se solapa con la secuencia existente ${formatFiscalSequenceNumber(overlap.documentType as AllocatableDocumentType, overlap.startNumber)}–${formatFiscalSequenceNumber(overlap.documentType as AllocatableDocumentType, overlap.endNumber)}.`,
        );
      }
      const row = await repos.fiscalSequences.create({
        companyId,
        documentType,
        prefix: documentType,
        startNumber,
        endNumber,
        currentNumber: data.currentNumber ?? 0,
        expiresAt: data.expiresAt,
        isActive: true,
      });
      return this.toSequenceView(this.mapSequenceRow(row, data.alertThreshold, data.authorizationNumber));
    }

    // Evitar solapamiento de rangos activos para el mismo (companyId, documentType)
    const overlap = Array.from(this.store.sequences.values()).find(
      (seq) =>
        seq.companyId === data.companyId &&
        seq.documentType === documentType &&
        seq.isActive &&
        startNumber! <= seq.endNumber &&
        endNumber! >= seq.startNumber,
    );
    if (overlap) {
      throw new BadRequestException(
        `El rango ${formatFiscalSequenceNumber(documentType, startNumber)}–${formatFiscalSequenceNumber(documentType, endNumber)} se solapa con la secuencia existente ${formatFiscalSequenceNumber(overlap.documentType, overlap.startNumber)}–${formatFiscalSequenceNumber(overlap.documentType, overlap.endNumber)}.`,
      );
    }

    const now = new Date().toISOString();
    const record: FiscalSequenceRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      documentType,
      startNumber,
      endNumber,
      currentNumber: data.currentNumber ?? 0,
      authorizationNumber: data.authorizationNumber,
      alertThreshold: data.alertThreshold,
      expiresAt: data.expiresAt,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.store.sequences.set(record.id, record);
    return this.toSequenceView(record);
  }

  async updateSequence(sequenceId: string, payload: unknown): Promise<EnrichedFiscalSequenceView> {
    const parsed = updateFiscalSequenceSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de secuencia inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;

    if (repos) {
      const existing = await repos.fiscalSequences.findById(sequenceId);
      if (!existing) {
        throw new NotFoundException(`Secuencia fiscal ${sequenceId} no encontrada.`);
      }
      if (data.endNumber !== undefined) {
        const minAllowed = Math.max(existing.startNumber, existing.currentNumber);
        if (data.endNumber < minAllowed) {
          throw new BadRequestException(
            `endNumber no puede ser menor que ${minAllowed} (inicio o último consumido).`,
          );
        }
      }
      const updated = await repos.fiscalSequences.update(sequenceId, {
        ...(data.endNumber !== undefined ? { endNumber: data.endNumber } : {}),
        ...(data.expiresAt !== undefined ? { expiresAt: data.expiresAt } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      });
      if (!updated) {
        throw new NotFoundException(`Secuencia fiscal ${sequenceId} no encontrada.`);
      }
      return this.toSequenceView(
        this.mapSequenceRow(updated, data.alertThreshold, data.authorizationNumber),
      );
    }

    const sequence = this.store.sequences.get(sequenceId);
    if (!sequence) {
      throw new NotFoundException(`Secuencia fiscal ${sequenceId} no encontrada.`);
    }

    if (data.endNumber !== undefined) {
      const minAllowed = Math.max(sequence.startNumber, sequence.currentNumber);
      if (data.endNumber < minAllowed) {
        throw new BadRequestException(
          `endNumber no puede ser menor que ${minAllowed} (inicio o último consumido).`,
        );
      }
      sequence.endNumber = data.endNumber;
    }

    if (data.expiresAt !== undefined) sequence.expiresAt = data.expiresAt;
    if (data.isActive !== undefined) sequence.isActive = data.isActive;
    if (data.alertThreshold !== undefined) sequence.alertThreshold = data.alertThreshold;
    if (data.authorizationNumber !== undefined) {
      sequence.authorizationNumber = data.authorizationNumber;
    }
    sequence.updatedAt = new Date().toISOString();

    return this.toSequenceView(sequence);
  }

  async listSequences(companyId?: string): Promise<EnrichedFiscalSequenceView[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.fiscalSequences.listByCompany(resolvedCompanyId);
      return rows.map((row) => this.toSequenceView(this.mapSequenceRow(row)));
    }

    const all = Array.from(this.store.sequences.values());
    const filtered = companyId ? all.filter((s) => s.companyId === companyId) : all;
    return filtered.map((s) => this.toSequenceView(s));
  }

  async allocateNextById(sequenceId: string, now: Date = new Date()) {
    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.fiscalSequences.findById(sequenceId);
      if (!row) {
        throw new NotFoundException(`Secuencia fiscal ${sequenceId} no encontrada.`);
      }
      const record = this.mapSequenceRow(row);
      const allocated = this.consumeSequence(record, now);
      await repos.fiscalSequences.update(record.id, { currentNumber: record.currentNumber });
      return allocated;
    }

    const sequence = this.store.sequences.get(sequenceId);
    if (!sequence) {
      throw new NotFoundException(`Secuencia fiscal ${sequenceId} no encontrada.`);
    }
    return this.consumeSequence(sequence, now);
  }

  async allocateNextForCompany(
    companyId: string,
    documentType: AllocatableDocumentType,
    now: Date = new Date(),
  ) {
    const todayIso = now.toISOString().slice(0, 10);
    const repos = this.database.repositories;

    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.fiscalSequences.listByCompany(resolvedCompanyId);
      const candidateRow = rows
        .filter(
          (seq) =>
            seq.documentType === documentType && seq.isActive && seq.expiresAt >= todayIso,
        )
        .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];

      if (!candidateRow) {
        throw new BadRequestException(
          `No existe una secuencia fiscal activa y vigente para ${documentType}. Cree una secuencia en /v1/fiscal/sequences antes de facturar.`,
        );
      }

      const record = this.mapSequenceRow(candidateRow);
      const allocated = this.consumeSequence(record, now);
      await repos.fiscalSequences.update(record.id, { currentNumber: record.currentNumber });
      return allocated;
    }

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

  private mapSequenceRow(
    row: {
      id: string;
      companyId: string;
      documentType: string;
      startNumber: number;
      endNumber: number;
      currentNumber: number;
      expiresAt: string;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
    },
    alertThreshold = 10,
    authorizationNumber?: string,
  ): FiscalSequenceRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      documentType: row.documentType as AllocatableDocumentType,
      startNumber: row.startNumber,
      endNumber: row.endNumber,
      currentNumber: row.currentNumber,
      authorizationNumber,
      alertThreshold,
      expiresAt: row.expiresAt,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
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

  private toSequenceView(sequence: FiscalSequenceRecord): EnrichedFiscalSequenceView {
    const isElectronic = sequence.documentType.startsWith('E');
    const nextNum = sequence.currentNumber === 0 ? sequence.startNumber : sequence.currentNumber + 1;
    const isExhausted = nextNum > sequence.endNumber;
    const remainingCount = isExhausted ? 0 : sequence.endNumber - nextNum + 1;

    return {
      ...sequence,
      series: isElectronic ? 'E' : 'B',
      isElectronic,
      startFormatted: formatFiscalSequenceNumber(sequence.documentType, sequence.startNumber),
      endFormatted: formatFiscalSequenceNumber(sequence.documentType, sequence.endNumber),
      nextFormatted: isExhausted
        ? null
        : formatFiscalSequenceNumber(sequence.documentType, nextNum),
      remainingCount,
      isLowStock: remainingCount <= sequence.alertThreshold,
    };
  }
}
