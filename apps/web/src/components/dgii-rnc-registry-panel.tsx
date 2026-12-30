'use client';

import { usePermission } from './auth-gate';

import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';

interface SyncStatusResponse {
  state: 'idle' | 'running' | 'completed' | 'failed';
  sourceUrl?: string;
  format?: 'TXT_PIPE' | 'CSV';
  startedAt?: string;
  finishedAt?: string;
  processed: number;
  imported: number;
  skipped: number;
  error?: string;
  totalCount: number;
  mode: 'postgresql' | 'in-memory';
}

interface TaxpayerResult {
  taxId: string;
  legalName: string;
  commercialName?: string;
  economicActivity?: string;
  status: string;
  paymentRegime?: string;
  syncedAt: string;
}

interface ImportResponse {
  format: 'TXT_PIPE' | 'CSV';
  imported: number;
  skipped: number;
}

// 250 KB por lote para mantenerse muy por debajo del límite de Fastify (1 MB) y no congelar el navegador
const UPLOAD_CHUNK_BYTES = 250 * 1024;
const DEFAULT_SOURCE_URL = 'https://www.dgii.gov.do/app/WebApps/Consultas/RNC/DGII_RNC.zip';

export function DgiiRncRegistryPanel() {
  const canWrite = usePermission('fiscal:configure');
  const [syncStatus, setSyncStatus] = useState<SyncStatusResponse | null>(null);
  const [sourceUrl, setSourceUrl] = useState(DEFAULT_SOURCE_URL);
  const [format, setFormat] = useState<'AUTO' | 'TXT_PIPE' | 'CSV'>('AUTO');

  // Subida por lotes (archivos grandes 25 MB+)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadSummary, setUploadSummary] = useState<string | null>(null);

  // Pegado rápido de muestra
  const [sampleText, setSampleText] = useState('');

  // Buscador
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<TaxpayerResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [importing, setImporting] = useState(false);
  const [startingSync, setStartingSync] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const data = await apiGet<SyncStatusResponse>('/v1/fiscal/rnc/sync-status');
      setSyncStatus(data);
      if (data.sourceUrl) {
        setSourceUrl((prev) => (prev === DEFAULT_SOURCE_URL ? data.sourceUrl! : prev));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo consultar el estado del padrón DGII.',
      );
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  // Sondeo automático mientras haya una sincronización remota en curso
  useEffect(() => {
    if (syncStatus?.state !== 'running') return;
    const timer = window.setInterval(() => {
      void loadStatus();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [syncStatus?.state, loadStatus]);

  const handleStartRemoteSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setStartingSync(true);
    try {
      await apiPost('/v1/fiscal/rnc/sync', { url: sourceUrl.trim() || undefined });
      setSuccessMsg(
        'Descarga iniciada en segundo plano en el servidor. Puedes seguir usando la aplicación mientras se actualiza.',
      );
      await loadStatus();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo iniciar la descarga desde la DGII.',
      );
    } finally {
      setStartingSync(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setUploadProgress(null);
    setUploadSummary(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (file) {
      if (file.name.toLowerCase().endsWith('.csv')) {
        setFormat('CSV');
      } else if (file.name.toLowerCase().endsWith('.txt')) {
        setFormat('TXT_PIPE');
      }
    }
  };

  const handleChunkedUpload = async () => {
    if (!selectedFile) {
      setErrorMsg('Selecciona un archivo .txt o .csv para importar por lotes.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setImporting(true);
    setUploadProgress(0);
    setUploadSummary(null);

    let offset = 0;
    let leftover = '';
    let totalImported = 0;
    let totalSkipped = 0;
    let detectedFormat: 'TXT_PIPE' | 'CSV' | undefined = format === 'AUTO' ? undefined : format;

    const utf8Fatal = new TextDecoder('utf-8', { fatal: true });
    const win1252 = new TextDecoder('windows-1252');
    const decodeChunk = (buf: ArrayBuffer): string => {
      try {
        return utf8Fatal.decode(buf).normalize('NFC');
      } catch {
        return win1252.decode(buf).normalize('NFC');
      }
    };

    try {
      while (offset < selectedFile.size) {
        const end = Math.min(offset + UPLOAD_CHUNK_BYTES, selectedFile.size);
        const slice = selectedFile.slice(offset, end);
        const chunkText = leftover + decodeChunk(await slice.arrayBuffer());

        const isLast = end >= selectedFile.size;
        let payloadText: string;
        if (isLast) {
          payloadText = chunkText;
          leftover = '';
        } else {
          const lastNewline = chunkText.lastIndexOf('\n');
          if (lastNewline >= 0) {
            payloadText = chunkText.slice(0, lastNewline);
            leftover = chunkText.slice(lastNewline + 1);
          } else {
            // Línea más grande que el chunk; seguir acumulando hasta el siguiente salto
            leftover = chunkText;
            offset = end;
            setUploadProgress(Math.round((offset / selectedFile.size) * 100));
            continue;
          }
        }

        if (payloadText.trim().length > 0) {
          const res = await apiPost<ImportResponse>('/v1/fiscal/rnc/import', {
            content: payloadText,
            format: detectedFormat,
            allowEmpty: true,
          });
          detectedFormat = detectedFormat ?? res.format;
          totalImported += res.imported;
          totalSkipped += res.skipped;
        }

        offset = end;
        setUploadProgress(Math.round((offset / selectedFile.size) * 100));
        setUploadSummary(
          `Procesando: ${totalImported.toLocaleString()} importados · ${totalSkipped.toLocaleString()} omitidos`,
        );

        // Ceder el hilo principal para mantener la UI fluida en archivos de 25 MB+
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }

      setSuccessMsg(
        `Archivo "${selectedFile.name}" importado por lotes: ${totalImported.toLocaleString()} registros actualizados, ${totalSkipped.toLocaleString()} omitidos.`,
      );
      setSelectedFile(null);
      await loadStatus();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Error durante la carga por lotes: ${err.message}`
          : 'No se pudo completar la carga por lotes.',
      );
    } finally {
      setImporting(false);
    }
  };

  const handleImportSample = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sampleText.trim()) {
      setErrorMsg('Pega al menos una línea de muestra o selecciona un archivo.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setImporting(true);
    try {
      const payload: { content: string; format?: 'TXT_PIPE' | 'CSV' } = {
        content: sampleText,
      };
      if (format !== 'AUTO') {
        payload.format = format;
      }
      const res = await apiPost<ImportResponse>('/v1/fiscal/rnc/import', payload);
      setSuccessMsg(
        `Importación completada (${res.format}): ${res.imported.toLocaleString()} registros actualizados, ${res.skipped.toLocaleString()} omitidos.`,
      );
      setSampleText('');
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo importar la muestra.');
    } finally {
      setImporting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = lookupQuery.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Escribe un RNC (9 dígitos), Cédula (11) o al menos 2 letras de la razón social.');
      return;
    }
    setErrorMsg(null);
    setSearching(true);
    setLookupResults([]);
    try {
      const digits = trimmed.replace(/\D+/g, '');
      if (digits.length === 9 || digits.length === 11) {
        const single = await apiGet<TaxpayerResult>(`/v1/fiscal/rnc/${digits}`);
        setLookupResults([single]);
      } else {
        const list = await apiGet<TaxpayerResult[]>(
          `/v1/fiscal/rnc?q=${encodeURIComponent(trimmed)}`,
        );
        setLookupResults(list);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se encontraron contribuyentes con ese criterio en el padrón local.',
      );
    } finally {
      setSearching(false);
    }
  };

  const isRunningRemote = syncStatus?.state === 'running';

  return (
    <Card
      title="Padrón DGII (RNC / Cédula)"
      subtitle="Descarga en segundo plano desde la DGII (.zip/.txt/.csv) o sube archivos grandes (25 MB+) por lotes sin congelar la aplicación."
    >
      <div className="mb-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Contribuyentes activos</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900">
              {loadingStatus ? '...' : (syncStatus?.totalCount ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Almacenamiento</div>
            <div className="mt-0.5 text-sm font-bold text-slate-900">
              {syncStatus
                ? syncStatus.mode === 'postgresql'
                  ? 'PostgreSQL'
                  : 'En memoria'
                : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Estado sincronización</div>
            <div className="mt-1">
              {isRunningRemote ? (
                <Badge tone="info">Sincronizando...</Badge>
              ) : syncStatus?.state === 'completed' ? (
                <Badge tone="success">Completada</Badge>
              ) : syncStatus?.state === 'failed' ? (
                <Badge tone="warning">Falló</Badge>
              ) : (
                <Badge tone="neutral">En espera</Badge>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Última carga</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900">
                {syncStatus ? syncStatus.imported.toLocaleString() : '0'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loadingStatus}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Refrescar
            </button>
          </div>
        </div>
      </div>

      {syncStatus && (isRunningRemote || syncStatus.state === 'completed' || syncStatus.state === 'failed') && (
        <div
          className={`mb-3 rounded-md border px-3 py-2 text-xs ${
            syncStatus.state === 'failed'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-sky-200 bg-sky-50 text-sky-900'
          }`}
        >
          <div className="font-semibold">
            {isRunningRemote
              ? 'Sincronización remota en curso...'
              : syncStatus.state === 'completed'
                ? 'Sincronización remota completada'
                : 'La sincronización remota falló'}
          </div>
          <div className="mt-0.5 text-[11px]">
            Procesados: <strong>{syncStatus.processed.toLocaleString()}</strong> · Importados:{' '}
            <strong>{syncStatus.imported.toLocaleString()}</strong> · Omitidos:{' '}
            <strong>{syncStatus.skipped.toLocaleString()}</strong>
            {syncStatus.format ? ` · Formato: ${syncStatus.format}` : ''}
          </div>
          {syncStatus.error && (
            <div className="mt-1 font-mono text-[11px] text-rose-700">{syncStatus.error}</div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Descarga remota en segundo plano */}
      <form
        hidden={!canWrite} onSubmit={(e) => void handleStartRemoteSync(e)}
        className="mb-4 space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs"
      >
        <div className="font-semibold text-slate-900">
          1. Descarga automática desde la DGII (en segundo plano)
        </div>
        <p className="text-[11px] text-slate-600">
          El servidor descarga y procesa el archivo en streaming (lotes de 500 filas) sin congelar
          tu navegador ni ocupar memoria extra.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            required
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://www.dgii.gov.do/app/WebApps/Consultas/RNC/DGII_RNC.zip"
            className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px]"
          />
          <button
            type="submit"
            disabled={startingSync || isRunningRemote}
            className="shrink-0 rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {isRunningRemote
              ? 'Descargando...'
              : startingSync
                ? 'Iniciando...'
                : 'Descargar desde DGII'}
          </button>
        </div>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Subida local por lotes (25 MB+ safe) */}
        <div hidden={!canWrite} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="font-semibold text-slate-800">
            2. Subir archivo local grande por lotes (.txt / .csv)
          </div>
          <p className="text-[11px] text-slate-500">
            Solo se guardan contribuyentes <strong>ACTIVO</strong>. Soporta UTF-8 y Windows-1252
            (Ñ y acentos en español).
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3 text-center transition hover:border-emerald-400 hover:bg-emerald-50/30 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700">
                {selectedFile ? selectedFile.name : 'Seleccionar archivo .txt o .csv'}
              </span>
              <span className="mt-0.5 text-[10px] text-slate-500">
                {selectedFile
                  ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · listo para subir en lotes de 250 KB`
                  : 'Haz clic para elegir desde tu equipo (trozos de 250 KB)'}
              </span>
              <input
                type="file"
                accept=".txt,.csv,text/plain,text/csv"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <label>
              <span className="block text-[11px] font-medium text-slate-600">Formato</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as typeof format)}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-2 text-xs"
              >
                <option value="AUTO">Auto-detectar</option>
                <option value="TXT_PIPE">TXT (|)</option>
                <option value="CSV">CSV (,)</option>
              </select>
            </label>
          </div>

          {selectedFile && (
            <div className="text-[11px] text-slate-600">
              Listo: <span className="font-mono font-medium">{selectedFile.name}</span> (
              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
            </div>
          )}

          {uploadProgress !== null && (
            <div className="space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>{uploadSummary ?? 'Iniciando...'}</span>
                <span className="font-mono font-semibold">{uploadProgress}%</span>
              </div>
            </div>
          )}

          <button
            type="button"
            hidden={!canWrite} onClick={() => void handleChunkedUpload()}
            disabled={importing || !selectedFile}
            className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {importing ? 'Subiendo por lotes...' : 'Subir archivo por lotes'}
          </button>

          <form hidden={!canWrite} onSubmit={(e) => void handleImportSample(e)} className="border-t border-slate-200 pt-2">
            <label className="block text-[11px] font-medium text-slate-600">
              O pega pocas líneas de prueba aquí
            </label>
            <textarea
              rows={2}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              placeholder="101001577|EMPRESA EJEMPLO SRL|EJEMPLO|COMERCIO|||||01/01/2020|ACTIVO|NORMAL"
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px]"
            />
            <button
              type="submit"
              disabled={importing || !sampleText.trim()}
              className="mt-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Importar muestra
            </button>
          </form>
        </div>

        {/* Buscador */}
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="font-semibold text-slate-800">3. Consultar padrón DGII</div>
          <form onSubmit={(e) => void handleLookup(e)} className="flex gap-2">
            <input
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="RNC, Cédula o razón social..."
              className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {searching ? '...' : 'Buscar'}
            </button>
          </form>

          {lookupResults.length > 0 && (
            <div className="max-h-64 overflow-y-auto rounded border border-slate-200 bg-white">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-2 py-1.5">RNC / Cédula</th>
                    <th className="px-2 py-1.5">Razón social</th>
                    <th className="px-2 py-1.5">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lookupResults.map((row) => (
                    <tr key={row.taxId}>
                      <td className="px-2 py-1.5 font-mono">{row.taxId}</td>
                      <td className="px-2 py-1.5">
                        <div className="font-medium text-slate-800">{row.legalName}</div>
                        {row.paymentRegime && (
                          <div className="text-[10px] text-slate-500">
                            Régimen: {row.paymentRegime}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        <Badge tone={row.status === 'ACTIVO' ? 'success' : 'warning'}>
                          {row.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
