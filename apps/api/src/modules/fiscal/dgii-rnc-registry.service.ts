import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  decodeDgiiRegistryBuffer,
  detectDgiiRegistryFormat,
  parseDgiiTaxpayerLine,
  parseDgiiTaxpayerRegistry,
  type DgiiTaxpayerRecord,
} from '@rubro/locale-do';
import { DatabaseService } from '../database/database.service';

export interface DgiiTaxpayerView extends DgiiTaxpayerRecord {
  syncedAt: string;
}

export interface DgiiSyncStatus {
  state: 'idle' | 'running' | 'completed' | 'failed';
  sourceUrl?: string;
  format?: 'TXT_PIPE' | 'CSV';
  startedAt?: string;
  finishedAt?: string;
  processed: number;
  imported: number;
  skipped: number;
  error?: string;
}

export const DEFAULT_DGII_RNC_URL =
  process.env.DGII_RNC_SOURCE_URL?.trim() ||
  'https://www.dgii.gov.do/app/WebApps/Consultas/RNC/DGII_RNC.zip';

const UPSERT_BATCH_SIZE = 500;

@Injectable()
export class DgiiRncRegistryService {
  private readonly memoryRegistry = new Map<string, DgiiTaxpayerView>();
  private syncStatus: DgiiSyncStatus = {
    state: 'idle',
    sourceUrl: DEFAULT_DGII_RNC_URL,
    processed: 0,
    imported: 0,
    skipped: 0,
  };

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async lookupByTaxId(rawTaxId: string): Promise<DgiiTaxpayerView> {
    const taxId = rawTaxId.replace(/\D+/g, '');
    if (taxId.length !== 9 && taxId.length !== 11) {
      throw new BadRequestException('El RNC debe tener 9 dígitos o la Cédula 11 dígitos.');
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
      throw new BadRequestException(
        'Debe indicar al menos 2 caracteres para buscar por razón social.',
      );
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

  async getSyncStatus(): Promise<
    DgiiSyncStatus & { totalCount: number; mode: 'postgresql' | 'in-memory' }
  > {
    const stats = await this.getStats();
    return {
      ...this.syncStatus,
      totalCount: stats.count,
      mode: stats.mode,
    };
  }

  /**
   * Inicia la descarga y lectura en streaming del padrón DGII desde una URL remota (.zip, .txt o .csv)
   * en segundo plano para no bloquear ni congelar la aplicación.
   */
  startRemoteSync(rawBody?: unknown): DgiiSyncStatus {
    if (this.syncStatus.state === 'running') {
      throw new ConflictException('Ya hay una sincronización del padrón DGII en curso.');
    }

    const body = (rawBody ?? {}) as { url?: unknown };
    const candidateUrl =
      typeof body.url === 'string' && body.url.trim().length > 0
        ? body.url.trim()
        : DEFAULT_DGII_RNC_URL;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(candidateUrl);
    } catch {
      throw new BadRequestException('La URL de origen del padrón DGII no es válida.');
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new BadRequestException('La URL de sincronización debe usar http:// o https://.');
    }

    this.syncStatus = {
      state: 'running',
      sourceUrl: parsedUrl.toString(),
      startedAt: new Date().toISOString(),
      processed: 0,
      imported: 0,
      skipped: 0,
    };

    void this.runRemoteSyncInBackground(parsedUrl.toString());
    return { ...this.syncStatus };
  }

  private async runRemoteSyncInBackground(url: string): Promise<void> {
    let tempDir: string | null = null;
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'Rubro-ERP/0.1 (+https://github.com/gntech-dev/rubro)' },
      });
      if (!response.ok || !response.body) {
        throw new Error(`Descarga fallida (HTTP ${response.status}) desde ${url}.`);
      }

      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
      const isZip = url.toLowerCase().includes('.zip') || contentType.includes('zip');
      const webStream = Readable.fromWeb(
        response.body as Parameters<typeof Readable.fromWeb>[0],
      );

      if (isZip) {
        tempDir = await mkdtemp(join(tmpdir(), 'rubro-dgii-'));
        const zipPath = join(tempDir, 'DGII_RNC.zip');
        await pipeline(webStream, createWriteStream(zipPath));

        const unzip = spawn('unzip', ['-p', zipPath], { stdio: ['ignore', 'pipe', 'pipe'] });
        let stderr = '';
        unzip.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString('utf8');
        });

        // Capture close before reading. The final database flush can outlive unzip.
        const closed = new Promise<number | null | Error>((resolve) => {
          unzip.once('error', resolve);
          unzip.once('close', resolve);
        });
        try {
          await this.ingestStream(unzip.stdout);
        } catch (error) {
          unzip.kill();
          await closed;
          throw error;
        }
        const exitCode = await closed;
        if (exitCode instanceof Error) throw exitCode;
        if (exitCode !== 0) {
          throw new Error(`No se pudo descomprimir el ZIP DGII (código ${exitCode}): ${stderr}`);
        }
      } else {
        await this.ingestStream(webStream);
      }

      this.syncStatus = {
        ...this.syncStatus,
        state: 'completed',
        finishedAt: new Date().toISOString(),
      };
    } catch (err) {
      this.syncStatus = {
        ...this.syncStatus,
        state: 'failed',
        finishedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Error desconocido al sincronizar padrón DGII.',
      };
    } finally {
      if (tempDir) {
        await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  }

  private async ingestStream(stream: NodeJS.ReadableStream): Promise<void> {
    let format: 'TXT_PIPE' | 'CSV' | undefined;
    let batch: DgiiTaxpayerRecord[] = [];
    let pendingBytes: Buffer = Buffer.alloc(0);

    const handleLine = async (rawLineBytes: Buffer) => {
      const line = decodeDgiiRegistryBuffer(rawLineBytes);
      if (!line.trim()) return;
      if (!format) {
        format = detectDgiiRegistryFormat(line);
        this.syncStatus.format = format;
      }

      this.syncStatus.processed++;
      const parsed = parseDgiiTaxpayerLine(line, format);
      if (!parsed || parsed.status !== 'ACTIVO') {
        this.syncStatus.skipped++;
        return;
      }

      batch.push(parsed);
      if (batch.length >= UPSERT_BATCH_SIZE) {
        await this.flushBatch(batch);
        this.syncStatus.imported += batch.length;
        batch = [];
        // Ceder el event loop para mantener la API responsiva en archivos de 25 MB+
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    };

    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk)
        ? chunk
        : typeof chunk === 'string'
          ? Buffer.from(chunk, 'utf8')
          : Buffer.from(chunk);
      pendingBytes = pendingBytes.length === 0 ? buf : Buffer.concat([pendingBytes, buf]);

      let start = 0;
      while (true) {
        const nlIdx = pendingBytes.indexOf(0x0a, start);
        if (nlIdx === -1) break;
        const lineEnd = nlIdx > start && pendingBytes[nlIdx - 1] === 0x0d ? nlIdx - 1 : nlIdx;
        await handleLine(pendingBytes.subarray(start, lineEnd));
        start = nlIdx + 1;
      }
      pendingBytes = pendingBytes.subarray(start);
    }

    if (pendingBytes.length > 0) {
      await handleLine(pendingBytes);
    }

    if (batch.length > 0) {
      await this.flushBatch(batch);
      this.syncStatus.imported += batch.length;
    }
  }

  private async flushBatch(records: DgiiTaxpayerRecord[]): Promise<void> {
    const repos = this.database.repositories;
    if (repos) {
      await repos.dgiiTaxpayers.upsertBatch(
        records.map((r) => ({
          taxId: r.taxId,
          legalName: r.legalName,
          commercialName: r.commercialName ?? null,
          economicActivity: r.economicActivity ?? null,
          registrationDate: r.registrationDate ?? null,
          status: r.status,
          paymentRegime: r.paymentRegime ?? null,
        })),
      );
      return;
    }

    const now = new Date().toISOString();
    for (const r of records) {
      this.memoryRegistry.set(r.taxId, { ...r, syncedAt: now });
    }
  }

  async importContent(body: unknown): Promise<{
    format: 'TXT_PIPE' | 'CSV';
    imported: number;
    skipped: number;
  }> {
    const payload = (body ?? {}) as {
      content?: unknown;
      format?: unknown;
      allowEmpty?: unknown;
    };
    if (typeof payload.content !== 'string' || payload.content.trim().length === 0) {
      throw new BadRequestException(
        'Debe proporcionar el contenido TXT (delimitado por |) o CSV del padrón DGII en el campo "content".',
      );
    }
    const explicitFormat =
      payload.format === 'TXT_PIPE' || payload.format === 'CSV' ? payload.format : undefined;

    const parsed = parseDgiiTaxpayerRegistry(payload.content, {
      format: explicitFormat,
      activeOnly: true,
    });
    if (parsed.records.length === 0) {
      if (payload.allowEmpty === true) {
        return { format: parsed.format, imported: 0, skipped: parsed.skipped };
      }
      throw new BadRequestException(
        'No se encontraron registros válidos de RNC/Cédula en el archivo proporcionado.',
      );
    }

    await this.flushBatch(parsed.records);
    return {
      format: parsed.format,
      imported: parsed.records.length,
      skipped: parsed.skipped,
    };
  }
}
