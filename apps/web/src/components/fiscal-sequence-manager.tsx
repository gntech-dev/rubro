'use client';

import { usePermission } from './auth-gate';

import { parseFiscalSequence } from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiPatch, apiPost } from '../lib/api';
import { useAuthSession } from './auth-gate';

interface ApiSequenceView {
  id: string;
  companyId: string;
  series: 'B' | 'E';
  isElectronic: boolean;
  documentType: string;
  startNumber: number;
  endNumber: number;
  currentNumber: number;
  startFormatted: string;
  endFormatted: string;
  nextFormatted: string | null;
  remainingCount: number;
  isLowStock: boolean;
  expiresAt: string;
  alertThreshold: number;
  authorizationNumber?: string;
  isActive: boolean;
}

const B_TYPES = [
  { code: 'B01', label: 'B01 — Crédito Fiscal' },
  { code: 'B02', label: 'B02 — Consumo' },
  { code: 'B03', label: 'B03 — Nota de Débito' },
  { code: 'B04', label: 'B04 — Nota de Crédito' },
  { code: 'B11', label: 'B11 — Compras (Informales)' },
  { code: 'B13', label: 'B13 — Gastos Menores' },
  { code: 'B14', label: 'B14 — Regímenes Especiales' },
  { code: 'B15', label: 'B15 — Gubernamental' },
] as const;

const E_TYPES = [
  { code: 'E31', label: 'E31 — Crédito Fiscal Electrónico' },
  { code: 'E32', label: 'E32 — Consumo Electrónico' },
  { code: 'E34', label: 'E34 — Nota de Crédito Electrónica' },
  { code: 'E41', label: 'E41 — Compras Electrónico' },
  { code: 'E43', label: 'E43 — Gastos Menores Electrónico' },
] as const;

const DOC_TYPE_SHORT: Record<string, string> = {
  B01: 'Crédito Fiscal',
  B02: 'Consumo',
  B03: 'Nota de Débito',
  B04: 'Nota de Crédito',
  B11: 'Compras Informales',
  B13: 'Gastos Menores',
  B14: 'Régimen Especial',
  B15: 'Gubernamental',
  E31: 'Crédito Fiscal e-CF',
  E32: 'Consumo e-CF',
  E34: 'Nota de Crédito e-CF',
  E41: 'Compras e-CF',
  E43: 'Gastos Menores e-CF',
  E44: 'Régimen Especial e-CF',
  E45: 'Gubernamental e-CF',
};

function formatNcf(documentType: string, seq: number): string {
  const pad = documentType.startsWith('E') ? 10 : 8;
  return `${documentType}${String(seq).padStart(pad, '0')}`;
}

type FilterMode = 'ALL' | 'B' | 'E' | 'ALERT';

export function FiscalSequenceManager() {
  const canWrite = usePermission('fiscal:configure');
  const { companyId } = useAuthSession();
  const resolvedCompanyId = companyId || 'default-company';

  const [series, setSeries] = useState<'B' | 'E'>('B');
  const [documentType, setDocumentType] = useState('B01');
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [lastUsed, setLastUsed] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [alertThreshold, setAlertThreshold] = useState('15');
  const [authorizationNumber, setAuthorizationNumber] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sequences, setSequences] = useState<ApiSequenceView[]>([]);

  const loadSequences = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<ApiSequenceView[]>(
        `/v1/fiscal/sequences?companyId=${encodeURIComponent(resolvedCompanyId)}`,
      );
      setSequences(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron cargar las secuencias fiscales.',
      );
    } finally {
      setLoading(false);
    }
  }, [resolvedCompanyId]);

  useEffect(() => {
    void loadSequences();
  }, [loadSequences]);

  const kpis = useMemo(() => {
    const active = sequences.filter((s) => s.isActive);
    const seriesB = active.filter((s) => s.series === 'B').length;
    const seriesE = active.filter((s) => s.series === 'E').length;
    const alerts = active.filter((s) => s.isLowStock || s.remainingCount === 0).length;
    return {
      activeCount: active.length,
      seriesB,
      seriesE,
      alerts,
    };
  }, [sequences]);

  const filteredSequences = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sequences.filter((seq) => {
      if (filterMode === 'B' && seq.series !== 'B') return false;
      if (filterMode === 'E' && seq.series !== 'E') return false;
      if (filterMode === 'ALERT' && !(seq.isActive && (seq.isLowStock || seq.remainingCount === 0))) {
        return false;
      }
      if (!q) return true;
      return (
        seq.documentType.toLowerCase().includes(q) ||
        (DOC_TYPE_SHORT[seq.documentType] ?? '').toLowerCase().includes(q) ||
        seq.startFormatted.toLowerCase().includes(q) ||
        seq.endFormatted.toLowerCase().includes(q) ||
        (seq.authorizationNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [sequences, search, filterMode]);

  const clearRange = () => {
    setStartInput('');
    setEndInput('');
    setExpiresAt('');
    setLastUsed('0');
    setAuthorizationNumber('');
  };

  const handleSeriesChange = (next: 'B' | 'E') => {
    setSeries(next);
    const defaultType = next === 'B' ? 'B01' : 'E31';
    setDocumentType(defaultType);
    clearRange();
    setErrorMsg(null);
  };

  const handleTypeChange = (nextType: string) => {
    setDocumentType(nextType);
    clearRange();
    setErrorMsg(null);
  };

  const resolveBound = (raw: string, expectedType: string): number | null => {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      return n > 0 ? n : null;
    }
    const parsed = parseFiscalSequence(trimmed);
    if (!parsed.valid) return null;
    if (`${parsed.series}${parsed.documentTypeCode}` !== expectedType) return null;
    return parsed.sequenceNumber ?? null;
  };

  const handleAddSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const startNum = resolveBound(startInput, documentType);
    const endNum = resolveBound(endInput, documentType);
    if (startNum === null || endNum === null) {
      setErrorMsg(
        `Formato inválido para ${documentType}. Ingrese un número o un comprobante completo (${formatNcf(documentType, 1)}).`,
      );
      return;
    }
    if (startNum > endNum) {
      setErrorMsg('El rango inicial debe ser menor o igual al rango final.');
      return;
    }

    const usedNum = Math.max(0, Number(lastUsed) || 0);
    if (usedNum !== 0 && (usedNum < startNum - 1 || usedNum > endNum)) {
      setErrorMsg('El último comprobante ya emitido debe ser 0 o estar dentro del rango.');
      return;
    }

    setSubmitting(true);
    try {
      await apiPost<ApiSequenceView>('/v1/fiscal/sequences', {
        companyId: resolvedCompanyId,
        documentType,
        startNumber: startNum,
        endNumber: endNum,
        currentNumber: usedNum,
        expiresAt,
        alertThreshold: Math.max(0, Number(alertThreshold) || 15),
        authorizationNumber: authorizationNumber.trim() || undefined,
      });
      setSuccessMsg(
        `Rango ${formatNcf(documentType, startNum)} – ${formatNcf(documentType, endNum)} registrado correctamente.`,
      );
      clearRange();
      setShowForm(false);
      await loadSequences();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al registrar la secuencia fiscal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (seq: ApiSequenceView) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiPatch<ApiSequenceView>(`/v1/fiscal/sequences/${seq.id}`, {
        isActive: !seq.isActive,
      });
      await loadSequences();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado del rango.',
      );
    }
  };

  const typeOptions = series === 'B' ? B_TYPES : E_TYPES;

  return (
    <Card
      title="Comprobantes fiscales y secuencias (NCF / e-CF)"
      subtitle="Rangos tradicionales Serie B (gracia DGII) y comprobantes electrónicos Serie E (e-CF)."
    >
      <div className="space-y-4">
        {/* KPIs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Rangos activos</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900">{kpis.activeCount}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Serie B (NCF)</div>
            <div className="mt-0.5 text-lg font-bold text-amber-700">{kpis.seriesB}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Serie E (e-CF)</div>
            <div className="mt-0.5 text-lg font-bold text-emerald-700">{kpis.seriesE}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Stock bajo / Agotados</div>
            <div
              className={`mt-0.5 text-lg font-bold ${
                kpis.alerts > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {kpis.alerts}
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tipo, rango o autorización..."
              className="w-56 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
              {(
                [
                  ['ALL', 'Todas'],
                  ['B', 'Serie B'],
                  ['E', 'Serie E'],
                  ['ALERT', 'Alertas'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterMode(key)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    filterMode === key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSequences()}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Actualizar
            </button>
            <button
              type="button"
              hidden={!canWrite} onClick={() => setShowForm((v) => !v)}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {showForm ? 'Cerrar formulario' : '+ Nuevo rango fiscal'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {successMsg}
          </div>
        )}

        {/* Formulario desplegable */}
        {showForm && (
          <form
            onSubmit={(e) => void handleAddSequence(e)}
            className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Serie</label>
              <div className="mt-1 inline-flex w-full rounded-lg border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => handleSeriesChange('B')}
                  className={`flex-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold transition ${
                    series === 'B'
                      ? 'bg-amber-100 text-amber-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Serie B
                </button>
                <button
                  type="button"
                  onClick={() => handleSeriesChange('E')}
                  className={`flex-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold transition ${
                    series === 'E'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Serie E (e-CF)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Tipo de comprobante</label>
              <select
                value={documentType}
                onChange={(e) => handleTypeChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {typeOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Comprobante inicial</label>
              <input
                type="text"
                required
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                placeholder={formatNcf(documentType, 1)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Comprobante final</label>
              <input
                type="text"
                required
                value={endInput}
                onChange={(e) => setEndInput(e.target.value)}
                placeholder={formatNcf(documentType, 100)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Último ya emitido (0 si es nuevo)
              </label>
              <input
                type="number"
                min={0}
                value={lastUsed}
                onChange={(e) => setLastUsed(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Vencimiento</label>
              <input
                type="date"
                required
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Alerta (restantes ≤)</label>
              <input
                type="number"
                min={0}
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Autorización DGII (opcional)
              </label>
              <input
                type="text"
                value={authorizationNumber}
                onChange={(e) => setAuthorizationNumber(e.target.value)}
                placeholder="DGII-GRACE-2026-01"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1 sm:col-span-2 lg:col-span-4">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Guardando...' : 'Registrar rango fiscal'}
              </button>
            </div>
          </form>
        )}

        {/* Tabla */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Tipo</th>
                <th className="px-3 py-2.5 font-semibold">Rango autorizado</th>
                <th className="px-3 py-2.5 font-semibold">Próximo</th>
                <th className="px-3 py-2.5 font-semibold">Disponibles</th>
                <th className="px-3 py-2.5 font-semibold">Vencimiento</th>
                <th className="px-3 py-2.5 font-semibold">Estado</th>
                <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSequences.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    {loading
                      ? 'Cargando secuencias fiscales...'
                      : sequences.length === 0
                        ? 'No hay rangos registrados todavía. Haz clic en "+ Nuevo rango fiscal" para cargar un rango B01 o B02.'
                        : 'Ningún rango coincide con el filtro actual.'}
                  </td>
                </tr>
              ) : (
                filteredSequences.map((seq) => {
                  const totalRange = Math.max(1, seq.endNumber - seq.startNumber + 1);
                  const pctRemaining = Math.min(
                    100,
                    Math.max(0, Math.round((seq.remainingCount / totalRange) * 100)),
                  );
                  const barTone =
                    seq.remainingCount === 0
                      ? 'bg-rose-500'
                      : seq.isLowStock
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';

                  return (
                    <tr key={seq.id} className="text-slate-700 hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">
                            {seq.documentType}
                          </span>
                          <Badge tone={seq.isElectronic ? 'success' : 'warning'}>
                            {seq.isElectronic ? 'e-CF' : 'Serie B'}
                          </Badge>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {DOC_TYPE_SHORT[seq.documentType] ?? 'Comprobante'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div>
                          {seq.startFormatted} – {seq.endFormatted}
                        </div>
                        {seq.authorizationNumber && (
                          <div className="text-[10px] text-slate-500">
                            Aut.: {seq.authorizationNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-900">
                        {seq.nextFormatted ?? 'Agotado'}
                      </td>
                      <td className="min-w-[140px] px-3 py-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-900">
                            {seq.remainingCount.toLocaleString()}
                          </span>
                          <span className="text-slate-500">/ {totalRange.toLocaleString()}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all ${barTone}`}
                            style={{ width: `${pctRemaining}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">{seq.expiresAt}</td>
                      <td className="px-3 py-2.5">
                        {!seq.isActive ? (
                          <Badge tone="neutral">Inactivo</Badge>
                        ) : seq.remainingCount === 0 ? (
                          <Badge tone="danger">Agotado</Badge>
                        ) : seq.isLowStock ? (
                          <Badge tone="warning">Stock bajo</Badge>
                        ) : (
                          <Badge tone="success">Activo</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          hidden={!canWrite} onClick={() => void handleToggleActive(seq)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {seq.isActive ? 'Pausar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
