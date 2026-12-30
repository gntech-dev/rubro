import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  parseDgiiTaxpayerRegistry,
  type DgiiTaxpayerRecord,
} from '@rubro/locale-do';
import { DatabaseService } from '../database/database.service';

export interface DgiiTaxpayerView extends DgiiTaxpayerRecord {
  syncedAt: string;
}

@Injectable()
export class DgiiRncRegistryService {
  private readonly memoryRegistry = new Map<string, DgiiTaxpayerView>();

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async lookupByTaxId(rawTaxId: string): Promise<DgiiTaxpayerView> {
    const taxId = rawTaxId.replace(/\D+/g, '');
    if (taxId.length !== 9 && taxId.length !== 11) {
      throw new BadRequestException(
        'El RNC debe tener 9 dígitos o la Cédula 11 dígitos.',
      );
    }

    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.dgiiTaxpayers.findByTaxId(taxId);
      if (!row) {
        throw new NotFoundException(
          `El RNC/Cédula ${taxId} no figura en el padrón DGII sincronizado.`,
        );
      }
      return {
        taxId: row.taxId,
        legalName: row.legalName,
        commercialName: row.commercialName ?? undefined,
        economicActivity: row.economicActivity ?? undefined,
        registrationDate: row.registrationDate ?? undefined,
        status: row.status,
        paymentRegime: row.paymentRegime ?? undefined,
        syncedAt: row.syncedAt.toISOString(),
      };
    }

    const found = this.memoryRegistry.get(taxId);
    if (!found) {
      throw new NotFoundException(
        `El RNC/Cédula ${taxId} no figura en el padrón DGII sincronizado.`,
      );
    }
    return found;
  }

  async searchByName(query: string): Promise<DgiiTaxpayerView[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      throw new BadRequestException('Debe indicar al menos 2 caracteres para buscar por razón social.');
    }

    const repos = this.database.repositories;
    if (repos) {
      const rows = await repos.dgiiTaxpayers.searchByName(trimmed, 20);
      return rows.map((row) => ({
        taxId: row.taxId,
        legalName: row.legalName,
        commercialName: row.commercialName ?? undefined,
        economicActivity: row.economicActivity ?? undefined,
        registrationDate: row.registrationDate ?? undefined,
        status: row.status,
        paymentRegime: row.paymentRegime ?? undefined,
        syncedAt: row.syncedAt.toISOString(),
      }));
    }

    const needle = trimmed.toLowerCase();
    return Array.from(this.memoryRegistry.values())
      .filter((r) => r.legalName.toLowerCase().includes(needle))
      .slice(0, 20);
  }

  async getStats(): Promise<{ count: number; mode: 'postgresql' | 'in-memory' }> {
    const repos = this.database.repositories;
    if (repos) {
      return { count: await repos.dgiiTaxpayers.count(), mode: 'postgresql' };
    }
    return { count: this.memoryRegistry.size, mode: 'in-memory' };
  }

  async importContent(body: unknown): Promise<{
    format: 'TXT_PIPE' | 'CSV';
    imported: number;
    skipped: number;
  }> {
    const payload = (body ?? {}) as { content?: unknown; format?: unknown };
    if (typeof payload.content !== 'string' || payload.content.trim().length === 0) {
      throw new BadRequestException(
        'Debe proporcionar el contenido TXT (delimitado por |) o CSV del padrón DGII en el campo "content".',
      );
    }
    const explicitFormat =
      payload.format === 'TXT_PIPE' || payload.format === 'CSV'
        ? payload.format
        : undefined;

    const parsed = parseDgiiTaxpayerRegistry(payload.content, explicitFormat);
    if (parsed.records.length === 0) {
      throw new BadRequestException(
        'No se encontraron registros válidos de RNC/Cédula en el archivo proporcionado.',
      );
    }

    const repos = this.database.repositories;
    if (repos) {
      const imported = await repos.dgiiTaxpayers.upsertBatch(
        parsed.records.map((r) => ({
          taxId: r.taxId,
          legalName: r.legalName,
          commercialName: r.commercialName ?? null,
          economicActivity: r.economicActivity ?? null,
          registrationDate: r.registrationDate ?? null,
          status: r.status,
          paymentRegime: r.paymentRegime ?? null,
        })),
      );
      return { format: parsed.format, imported, skipped: parsed.skipped };
    }

    const now = new Date().toISOString();
    for (const r of parsed.records) {
      this.memoryRegistry.set(r.taxId, { ...r, syncedAt: now });
    }
    return {
      format: parsed.format,
      imported: parsed.records.length,
      skipped: parsed.skipped,
    };
  }
}
