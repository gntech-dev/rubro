'use client';

import { parseFiscalSequence } from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPatch, apiPost } from '../lib/api';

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

function formatNcf(documentType: string, seq: number): string {
  const pad = documentType.startsWith('E') ? 10 : 8;
  return `${documentType}${String(seq).padStart(pad, '0')}`;
}

export function FiscalSequenceManager() {
  const [series, setSeries] = useState<'B' | 'E'>('B');
  const [documentType, setDocumentType] = useState('B01');
  const [startInput, setStartInput] = useState('B0100000001');
  const [endInput, setEndInput] = useState('B0100000100');
  const [lastUsed, setLastUsed] = useState('0');
  const [expiresAt, setExpiresAt] = useState('2027-12-31');
  const [alertThreshold, setAlertThreshold] = useState('15');
  const [authorizationNumber, setAuthorizationNumber] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sequences, setSequences] = useState<ApiSequenceView[]>([]);

  const loadSequences = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<ApiSequenceView[]>('/v1/fiscal/sequences?companyId=default-company');
      setSequences(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron cargar las secuencias fiscales.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSequences();
  }, [loadSequences]);

  const handleSeriesChange = (next: 'B' | 'E') => {
    setSeries(next);
    const defaultType = next === 'B' ? 'B01' : 'E31';
    setDocumentType(defaultType);
    setStartInput(formatNcf(defaultType, 1));
    setEndInput(formatNcf(defaultType, 100));
    setErrorMsg(null);
  };

  const handleTypeChange = (nextType: string) => {
    setDocumentType(nextType);
    setStartInput(formatNcf(nextType, 1));
    setEndInput(formatNcf(nextType, 100));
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
        companyId: 'default-company',
        documentType,
        startNumber: startNum,
        endNumber: endNum,
        currentNumber: usedNum,
        expiresAt,
        alertThreshold: Math.max(0, Number(alertThreshold) || 15),
        authorizationNumber: authorizationNumber.trim() || undefined,
      });
      setSuccessMsg(
        `Rango ${formatNcf(documentType, startNum)} – ${formatNcf(documentType, endNum)} registrado en la API.`,
      );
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
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el estado del rango.');
    }
  };

  const typeOptions = series === 'B' ? B_TYPES : E_TYPES;

  return (
    <Card
      title="Rangos Manuales de Comprobantes Fiscales (NCF Serie B y e-CF)"
      subtitle="Carga rangos tradicionales serie B (gracia DGII) y comprobantes electrónicos serie E (e-CF)."
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Badge tone="success">API en vivo</Badge>
          <span className="text-slate-500">
            {loading ? 'Consultando rangos...' : `${sequences.length} rango(s) registrado(s)`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadSequences()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Actualizar lista
        </button>
      </div>

      <form onSubmit={(e) => void handleAddSequence(e)} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-medium text-slate-700">Serie</label>
          <div className="mt-1 inline-flex w-full rounded-md border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => handleSeriesChange('B')}
              className={`flex-1 whitespace-nowrap rounded px-2 py-1 text-xs font-semibold transition ${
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
              className={`flex-1 whitespace-nowrap rounded px-2 py-1 text-xs font-semibold transition ${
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
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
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
            value={startInput}
            onChange={(e) => setStartInput(e.target.value)}
            placeholder={formatNcf(documentType, 1)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">Comprobante final</label>
          <input
            type="text"
            value={endInput}
            onChange={(e) => setEndInput(e.target.value)}
            placeholder={formatNcf(documentType, 100)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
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
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">Vencimiento</label>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">Alerta (restantes ≤)</label>
          <input
            type="number"
            min={0}
            value={alertThreshold}
            onChange={(e) => setAlertThreshold(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">Autorización DGII (opcional)</label>
          <input
            type="text"
            value={authorizationNumber}
            onChange={(e) => setAuthorizationNumber(e.target.value)}
            placeholder="DGII-GRACE-2026-01"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs">
            {errorMsg ? <span className="font-medium text-rose-700">{errorMsg}</span> : null}
            {successMsg ? <span className="font-medium text-emerald-700">{successMsg}</span> : null}
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? 'Guardando...' : 'Registrar rango fiscal'}
          </button>
        </div>
      </form>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Tipo</th>
              <th className="py-2 pr-3 font-medium">Rango</th>
              <th className="py-2 pr-3 font-medium">Próximo</th>
              <th className="py-2 pr-3 font-medium">Restantes</th>
              <th className="py-2 pr-3 font-medium">Vencimiento</th>
              <th className="py-2 pr-3 font-medium">Estado</th>
              <th className="py-2 font-medium text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sequences.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-4 text-center text-slate-500">
                  {loading
                    ? 'Cargando secuencias fiscales...'
                    : 'No hay rangos registrados todavía. Crea un rango B01 o B02 arriba para empezar a facturar.'}
                </td>
              </tr>
            ) : (
              sequences.map((seq) => (
                <tr key={seq.id} className="text-slate-700">
                  <td className="py-2 pr-3 font-semibold">{seq.documentType}</td>
                  <td className="py-2 pr-3 font-mono text-[11px]">
                    {seq.startFormatted} – {seq.endFormatted}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-slate-900">
                    {seq.nextFormatted ?? 'Agotado'}
                  </td>
                  <td className="py-2 pr-3">{seq.remainingCount}</td>
                  <td className="py-2 pr-3">{seq.expiresAt}</td>
                  <td className="py-2 pr-3">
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
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(seq)}
                      className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {seq.isActive ? 'Pausar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
