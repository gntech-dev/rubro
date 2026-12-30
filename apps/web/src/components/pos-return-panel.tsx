'use client';

import { useState } from 'react';
import { apiPost } from '../lib/api';

export type PosReturnItem = {
  itemId?: string;
  sku?: string;
  name?: string;
  quantity?: string;
  lineTotal?: string;
  lineTax?: string;
  discountAmount?: string;
};

export type PosReturnRecord = {
  id: string;
  returnNumber: string;
  returnType: 'PARTIAL' | 'VOID';
  reason: string;
  authorizedByName: string;
  subtotal: string;
  taxTotal: string;
  discountTotal: string;
  grandTotal: string;
  refundMethod: string;
  refundPaymentsJson: Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }>;
  linesJson: Array<{
    lineIndex: number;
    name: string;
    quantity: number;
    grandTotal: string;
  }>;
  createdAt: string;
};

type ReturnPreview = {
  lineIndex: number;
  quantity: number;
  alreadyReturned: number;
  remainingQuantity: number;
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
  discount: string;
};

const METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  MIXED: 'Mixto',
};

const fmt = new Intl.NumberFormat('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rd = (value: string | number) => 'RD$' + fmt.format(Number(value || 0));

export function PosReturnPanel({
  receiptNumber,
  items,
  returnedByLine,
  priorReturns,
  activeSessionId,
  onCompleted,
}: {
  receiptNumber: string;
  items: PosReturnItem[];
  returnedByLine: Record<number, number>;
  priorReturns: PosReturnRecord[];
  activeSessionId?: string;
  onCompleted: () => Promise<void>;
}) {
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState<ReturnPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const linesWithBalance = items.map((item, idx) => {
    const sold = item.quantity && /^\d+$/.test(item.quantity) ? Number(item.quantity) : 0;
    const returned = returnedByLine[idx] ?? 0;
    const remaining = Math.max(0, sold - returned);
    const compatible =
      typeof item.quantity === 'string' &&
      /^\d+$/.test(item.quantity) &&
      typeof item.lineTotal === 'string' &&
      typeof item.lineTax === 'string';
    return { idx, item, sold, returned, remaining, compatible };
  });

  const hasRemaining = linesWithBalance.some((l) => l.remaining > 0 && l.compatible);

  const selectedLines = linesWithBalance
    .map((l) => ({ lineIndex: l.idx, quantity: Number(quantities[l.idx] || 0), remaining: l.remaining }))
    .filter((l) => Number.isInteger(l.quantity) && l.quantity > 0);

  async function runPreview(lineIndex: number, quantity: number) {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await apiPost<ReturnPreview>(
        `/v1/accounting/pos/receipts/${encodeURIComponent(receiptNumber)}/return-preview`,
        { lineIndex, quantity },
      );
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'No se pudo calcular la vista previa.');
    } finally {
      setBusy(false);
    }
  }

  async function submitReturn(returnType: 'PARTIAL' | 'VOID') {
    setError(null);
    setSuccess(null);
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setError('Indica un motivo de al menos 3 caracteres.');
      return;
    }
    if (returnType === 'PARTIAL' && selectedLines.length === 0) {
      setError('Indica una cantidad mayor a cero en al menos una línea.');
      return;
    }
    for (const l of selectedLines) {
      if (returnType === 'PARTIAL' && l.quantity > l.remaining) {
        setError(`La cantidad de la línea ${l.lineIndex + 1} supera el saldo (${l.remaining}).`);
        return;
      }
    }
    setBusy(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `ret-${receiptNumber}-${crypto.randomUUID()}`
          : `ret-${receiptNumber}-${Date.now()}`;
      const body: Record<string, unknown> = {
        returnType,
        reason: trimmedReason,
        refundSessionId: activeSessionId,
      };
      if (returnType === 'PARTIAL') {
        body.lines = selectedLines.map(({ lineIndex, quantity }) => ({ lineIndex, quantity }));
      }
      const created = await apiPost<PosReturnRecord>(
        `/v1/accounting/pos/receipts/${encodeURIComponent(receiptNumber)}/returns`,
        body,
        idempotencyKey,
      );
      setQuantities({});
      setReason('');
      setPreview(null);
      setSuccess(
        `${returnType === 'VOID' ? 'Anulación' : 'Devolución'} ${created.returnNumber} registrada por ${rd(created.grandTotal)}.`,
      );
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la devolución.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">Devoluciones y anulación</h3>
        <span className="text-[10px] font-medium uppercase text-slate-500">
          {hasRemaining ? 'Saldo disponible' : 'Totalmente devuelto'}
        </span>
      </div>

      {hasRemaining && (
        <div className="space-y-2">
          <div className="space-y-1.5">
            {linesWithBalance.map(({ idx, item, sold, returned, remaining, compatible }) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-900">
                    {item.name || `Línea ${idx + 1}`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Vendido: {sold}
                    {returned > 0 ? ` · Devuelto: ${returned}` : ''}
                    {' · '}Saldo: <strong>{remaining}</strong>
                  </div>
                </div>
                {compatible && remaining > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={remaining}
                      step={1}
                      placeholder="0"
                      value={quantities[idx] ?? ''}
                      onChange={(e) => {
                        setQuantities((prev) => ({ ...prev, [idx]: e.target.value }));
                        setPreview(null);
                      }}
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                      aria-label={`Cantidad a devolver de ${item.name || `línea ${idx + 1}`}`}
                    />
                    <button
                      type="button"
                      disabled={busy || !(Number(quantities[idx] || 0) > 0)}
                      onClick={() => void runPreview(idx, Number(quantities[idx]))}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      Vista previa
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    {compatible ? 'Sin saldo' : 'No compatible'}
                  </span>
                )}
              </div>
            ))}
          </div>

          {preview && (
            <div className="rounded border border-sky-200 bg-sky-50 px-2.5 py-2 text-[11px] text-sky-900">
              Vista previa línea {preview.lineIndex + 1} (cant. {preview.quantity}): Subtotal{' '}
              <strong>{rd(preview.subtotal)}</strong> · ITBIS <strong>{rd(preview.taxTotal)}</strong> ·
              Total <strong>{rd(preview.grandTotal)}</strong>
              {Number(preview.discount) > 0 ? ` · Desc. ${rd(preview.discount)}` : ''}
            </div>
          )}

          <label className="block space-y-1">
            <span className="font-medium text-slate-700">Motivo de devolución / anulación *</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej.: Producto defectuoso, error de cobro"
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || selectedLines.length === 0}
              onClick={() => void submitReturn('PARTIAL')}
              className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
            >
              {busy ? 'Procesando…' : 'Registrar devolución parcial'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitReturn('VOID')}
              className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-40"
            >
              {busy ? 'Procesando…' : 'Anular saldo restante'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-800">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
          {success}
        </p>
      )}

      {priorReturns.length > 0 && (
        <div className="space-y-1.5 border-t border-slate-200 pt-2">
          <div className="font-semibold text-slate-700">Historial de devoluciones</div>
          {priorReturns.map((ret) => (
            <div
              key={ret.id}
              className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
            >
              <div className="flex items-center justify-between font-semibold text-slate-900">
                <span>
                  {ret.returnNumber} · {ret.returnType === 'VOID' ? 'Anulación' : 'Parcial'}
                </span>
                <span>−{rd(ret.grandTotal)}</span>
              </div>
              <div className="text-slate-600">
                {ret.reason} · {METHOD_LABELS[ret.refundMethod] ?? ret.refundMethod} · Aut.:{' '}
                {ret.authorizedByName}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
