'use client';

import { parseFiscalSequence } from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useState } from 'react';

interface ManagedSequence {
  id: string;
  series: 'B' | 'E';
  documentType: string;
  startNumber: number;
  endNumber: number;
  currentNumber: number;
  expiresAt: string;
  alertThreshold: number;
  authorizationNumber?: string;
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [sequences, setSequences] = useState<ManagedSequence[]>([
    {
      id: 'demo-b01',
      series: 'B',
      documentType: 'B01',
      startNumber: 1,
      endNumber: 200,
      currentNumber: 14,
      expiresAt: '2027-12-31',
      alertThreshold: 20,
      authorizationNumber: 'DGII-GRACE-2026',
    },
    {
      id: 'demo-b02',
      series: 'B',
      documentType: 'B02',
      startNumber: 1,
      endNumber: 500,
      currentNumber: 492,
      expiresAt: '2027-12-31',
      alertThreshold: 15,
    },
  ]);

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

  const handleAddSequence = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const startNum = resolveBound(startInput, documentType);
    const endNum = resolveBound(endInput, documentType);
    if (startNum === null || endNum === null) {
      setErrorMsg(`Formato inválido para ${documentType}. Ingrese un número o un comprobante completo (${formatNcf(documentType, 1)}).`);
      return;
    }
    if (startNum > endNum) {
      setErrorMsg('El rango inicial debe ser menor o igual al rango final.');
      return;
    }

    const usedNum = Math.max(0, Number(lastUsed) || 0);
    if (usedNum !== 0 && (usedNum < startNum - 1 || usedNum > endNum)) {
      setErrorMsg(`El último comprobante usado debe ser 0 o estar entre ${startNum - 1} y ${endNum}.`);
      return;
    }

    const overlaps = sequences.some(
      (seq) => seq.documentType === documentType && startNum <= seq.endNumber && endNum >= seq.startNumber,
    );
    if (overlaps) {
      setErrorMsg(`El rango se solapa con otra secuencia activa de tipo ${documentType}.`);
      return;
    }

    setSequences((prev) => [
      {
        id: `seq-${Date.now()}`,
        series,
        documentType,
        startNumber: startNum,
        endNumber: endNum,
        currentNumber: usedNum,
        expiresAt,
        alertThreshold: Math.max(0, Number(alertThreshold) || 10),
      },
      ...prev,
    ]);
    setLastUsed('0');
  };

  const simulateEmit = (id: string) => {
    setSequences((prev) =>
      prev.map((seq) => {
        if (seq.id !== id) return seq;
        const nextNum = seq.currentNumber === 0 ? seq.startNumber : seq.currentNumber + 1;
        if (nextNum > seq.endNumber) return seq;
        return { ...seq, currentNumber: nextNum };
      }),
    );
  };

  return (
    <Card
      title="Rangos Manuales de Comprobantes Fiscales (NCF Serie B y e-CF)"
      subtitle="Período de gracia extendido DGII: ingrese manualmente sus rangos autorizados serie B (ej. B01, B02, B04) o serie E (e-CF) y controle vencimientos y alertas."
    >
      <div className="mb-4 flex gap-2 text-xs">
        <button
          type="button"
          onClick={() => handleSeriesChange('B')}
          className={`rounded-md px-3 py-1.5 font-semibold transition ${
            series === 'B'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          NCF Tradicional (Serie B — Gracia DGII)
        </button>
        <button
          type="button"
          onClick={() => handleSeriesChange('E')}
          className={`rounded-md px-3 py-1.5 font-semibold transition ${
            series === 'E'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          e-CF Electrónico (Serie E)
        </button>
      </div>

      <form onSubmit={handleAddSequence} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Tipo</span>
          <select
            value={documentType}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-slate-800"
          >
            {(series === 'B' ? B_TYPES : E_TYPES).map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">Desde (NCF o #)</span>
          <input
            type="text"
            value={startInput}
            onChange={(e) => setStartInput(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-slate-800"
          />
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">Hasta (NCF o #)</span>
          <input
            type="text"
            value={endInput}
            onChange={(e) => setEndInput(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-slate-800"
          />
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">Último usado (#)</span>
          <input
            type="number"
            min="0"
            value={lastUsed}
            onChange={(e) => setLastUsed(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-slate-800"
          />
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">Vence DGII</span>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-slate-800"
          />
        </label>

        <div className="flex flex-col justify-end gap-1">
          <input
            type="hidden"
            value={alertThreshold}
            onChange={(e) => setAlertThreshold(e.target.value)}
          />
          <button
            type="submit"
            className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
          >
            Agregar Rango
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-3">Tipo</th>
              <th className="py-2 pr-3">Desde</th>
              <th className="py-2 pr-3">Hasta</th>
              <th className="py-2 pr-3">Próximo</th>
              <th className="py-2 pr-3">Disponibles</th>
              <th className="py-2 pr-3">Vence</th>
              <th className="py-2 pr-3">Estado</th>
              <th className="py-2 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sequences.map((seq) => {
              const nextNum = seq.currentNumber === 0 ? seq.startNumber : seq.currentNumber + 1;
              const exhausted = nextNum > seq.endNumber;
              const remaining = exhausted ? 0 : seq.endNumber - nextNum + 1;
              const lowStock = remaining <= seq.alertThreshold;

              return (
                <tr key={seq.id} className="text-slate-700">
                  <td className="py-2 pr-3 font-semibold">{seq.documentType}</td>
                  <td className="py-2 pr-3 font-mono">{formatNcf(seq.documentType, seq.startNumber)}</td>
                  <td className="py-2 pr-3 font-mono">{formatNcf(seq.documentType, seq.endNumber)}</td>
                  <td className="py-2 pr-3 font-mono font-semibold text-slate-900">
                    {exhausted ? 'AGOTADO' : formatNcf(seq.documentType, nextNum)}
                  </td>
                  <td className="py-2 pr-3 font-mono">{remaining}</td>
                  <td className="py-2 pr-3">{seq.expiresAt}</td>
                  <td className="py-2 pr-3">
                    <Badge tone={exhausted ? 'danger' : lowStock ? 'warning' : 'success'}>
                      {exhausted ? 'Agotado' : lowStock ? 'Por agotarse' : 'Activo'}
                    </Badge>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      disabled={exhausted}
                      onClick={() => simulateEmit(seq.id)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Emitir siguiente
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
