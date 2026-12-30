'use client';

import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';

interface RegistryStats {
  count: number;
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

export function DgiiRncRegistryPanel() {
  const [stats, setStats] = useState<RegistryStats | null>(null);
  const [format, setFormat] = useState<'AUTO' | 'TXT_PIPE' | 'CSV'>('AUTO');
  const [rawContent, setRawContent] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<TaxpayerResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [loadingStats, setLoadingStats] = useState(true);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const data = await apiGet<RegistryStats>('/v1/fiscal/rnc/stats');
      setStats(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo consultar el estado del padrón DGII.',
      );
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const text = await file.text();
      setRawContent(text);
      setSelectedFileName(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
      if (file.name.toLowerCase().endsWith('.csv')) {
        setFormat('CSV');
      } else if (file.name.toLowerCase().endsWith('.txt')) {
        setFormat('TXT_PIPE');
      }
    } catch {
      setErrorMsg('No se pudo leer el archivo seleccionado.');
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawContent.trim()) {
      setErrorMsg('Selecciona un archivo .txt/.csv o pega registros del padrón DGII.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setImporting(true);
    try {
      const payload: { content: string; format?: 'TXT_PIPE' | 'CSV' } = {
        content: rawContent,
      };
      if (format !== 'AUTO') {
        payload.format = format;
      }
      const res = await apiPost<ImportResponse>('/v1/fiscal/rnc/import', payload);
      setSuccessMsg(
        `Importación completada (${res.format}): ${res.imported.toLocaleString()} registros actualizados, ${res.skipped.toLocaleString()} omitidos.`,
      );
      setRawContent('');
      setSelectedFileName(null);
      await loadStats();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo importar el padrón DGII.');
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

  return (
    <Card
      title="Padrón DGII (RNC / Cédula)"
      subtitle="Carga o actualiza el archivo diario oficial de la DGII (.txt delimitado por | o .csv) y consulta contribuyentes en vivo."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={stats && stats.count > 0 ? 'success' : 'warning'}>
            {loadingStats
              ? 'Consultando...'
              : `${(stats?.count ?? 0).toLocaleString()} contribuyentes`}
          </Badge>
          {stats && (
            <Badge tone={stats.mode === 'postgresql' ? 'success' : 'info'}>
              {stats.mode === 'postgresql' ? 'PostgreSQL' : 'En memoria'}
            </Badge>
          )}
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loadingStats}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Refrescar conteo
        </button>
      </div>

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

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={(e) => void handleImport(e)}
          className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
        >
          <div className="font-semibold text-slate-800">Cargar o actualizar archivo TXT / CSV</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="sm:col-span-2">
              <span className="block text-[11px] font-medium text-slate-600">
                Archivo oficial DGII (.txt / .csv)
              </span>
              <input
                type="file"
                accept=".txt,.csv,text/plain,text/csv"
                onChange={(e) => void handleFileChange(e)}
                className="mt-1 block w-full text-[11px] text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-slate-900 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-white hover:file:bg-slate-800"
              />
            </label>
            <label>
              <span className="block text-[11px] font-medium text-slate-600">Formato</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as typeof format)}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              >
                <option value="AUTO">Auto-detectar</option>
                <option value="TXT_PIPE">TXT (|)</option>
                <option value="CSV">CSV (,)</option>
              </select>
            </label>
          </div>

          {selectedFileName && (
            <div className="text-[11px] text-slate-600">
              Archivo listo: <span className="font-mono font-medium">{selectedFileName}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600">
              O pega líneas de muestra aquí
            </label>
            <textarea
              rows={3}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder="101001577|EMPRESA EJEMPLO SRL|EJEMPLO|COMERCIO|||||01/01/2020|ACTIVO|NORMAL"
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px]"
            />
          </div>

          <button
            type="submit"
            disabled={importing || !rawContent.trim()}
            className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {importing ? 'Importando...' : 'Importar al padrón local'}
          </button>
        </form>

        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="font-semibold text-slate-800">Consultar padrón DGII</div>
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
            <div className="max-h-48 overflow-y-auto rounded border border-slate-200 bg-white">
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
