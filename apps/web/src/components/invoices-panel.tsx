'use client';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { apiPost, apiUrl } from '../lib/api';

export interface InvoiceCustomerOption {
  id: string;
  legalName: string;
  taxId?: string;
  fiscalClassification: string;
}

export interface InvoiceItemOption {
  id: string;
  sku: string;
  name: string;
  itemType: 'PRODUCT' | 'SERVICE';
  unitPrice: string;
  taxCategory: 'STANDARD' | 'REDUCED' | 'ZERO' | 'EXEMPT';
}

export interface InvoiceListRecord {
  id: string;
  documentType: string;
  eNcf: string;
  buyerLegalName?: string;
  buyerTaxId?: string;
  status: string;
  currency: string;
  grandTotal: string;
  taxTotal?: string;
  subtotal?: string;
  issueDate: string;
  isElectronic?: boolean;
}

type DraftLine = {
  key: string;
  itemId: string;
  name: string;
  itemType: 'PRODUCT' | 'SERVICE';
  quantity: string;
  unitPrice: string;
  taxCategory: 'STANDARD' | 'REDUCED' | 'ZERO' | 'EXEMPT';
};

const INVOICE_TYPES = [
  { code: 'B02', label: 'B02 — Consumo (Serie B)' },
  { code: 'B01', label: 'B01 — Crédito Fiscal (Serie B)' },
  { code: 'B14', label: 'B14 — Régimen Especial (Serie B)' },
  { code: 'B15', label: 'B15 — Gubernamental (Serie B)' },
  { code: 'E32', label: 'E32 — Consumo (e-CF)' },
  { code: 'E31', label: 'E31 — Crédito Fiscal (e-CF)' },
  { code: 'E44', label: 'E44 — Régimen Especial (e-CF)' },
  { code: 'E45', label: 'E45 — Gubernamental (e-CF)' },
];

const TAX_RATE: Record<DraftLine['taxCategory'], number> = {
  STANDARD: 0.18,
  REDUCED: 0.16,
  ZERO: 0,
  EXEMPT: 0,
};

const STATUS_META: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
  ACCEPTED: { label: 'Aceptada', tone: 'success' },
  ACCEPTED_CONDITIONAL: { label: 'Aceptada cond.', tone: 'warning' },
  ISSUED_PENDING_DGII: { label: 'Pendiente DGII', tone: 'warning' },
  REJECTED: { label: 'Rechazada', tone: 'danger' },
  VOIDED: { label: 'Anulada', tone: 'danger' },
  DRAFT: { label: 'Borrador', tone: 'neutral' },
};

const fmt = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rd = (value: number | string) => `RD$${fmt.format(Number(value || 0))}`;

function newLine(): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    itemId: '',
    name: '',
    itemType: 'SERVICE',
    quantity: '1',
    unitPrice: '0.00',
    taxCategory: 'STANDARD',
  };
}

function docTypeForClassification(classification: string, isElectronic: boolean): string {
  const map: Record<string, string> = isElectronic
    ? {
        CREDITO_FISCAL: 'E31',
        REGIMEN_ESPECIAL: 'E44',
        GUBERNAMENTAL: 'E45',
        FINAL_CONSUMER: 'E32',
      }
    : {
        CREDITO_FISCAL: 'B01',
        REGIMEN_ESPECIAL: 'B14',
        GUBERNAMENTAL: 'B15',
        FINAL_CONSUMER: 'B02',
      };
  return map[classification] ?? (isElectronic ? 'E32' : 'B02');
}

export function InvoicesPanel({
  companyId,
  customers,
  items,
  invoices,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  customers: InvoiceCustomerOption[];
  items: InvoiceItemOption[];
  invoices: InvoiceListRecord[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const [showComposer, setShowComposer] = useState(false);
  const [docType, setDocType] = useState('B02');
  const [customerId, setCustomerId] = useState('');
  const [paymentType, setPaymentType] = useState<'1' | '2'>('1');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);
  const [submitting, setSubmitting] = useState(false);
  const [transmittingId, setTransmittingId] = useState<string | null>(null);

  // Filtros del historial
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [seriesFilter, setSeriesFilter] = useState<'ALL' | 'B' | 'E'>('ALL');

  // Resumen KPI
  const stats = useMemo(() => {
    let billed = 0;
    let itbis = 0;
    let creditNotes = 0;
    let pendingEcf = 0;
    for (const inv of invoices) {
      const isCN = inv.documentType === 'B04' || inv.documentType === 'E34';
      if (isCN) {
        creditNotes += 1;
        billed -= Number(inv.grandTotal || 0);
        itbis -= Number(inv.taxTotal || 0);
      } else if (inv.status !== 'VOIDED') {
        billed += Number(inv.grandTotal || 0);
        itbis += Number(inv.taxTotal || 0);
      }
      if (inv.status === 'ISSUED_PENDING_DGII') pendingEcf += 1;
    }
    return {
      count: invoices.length,
      billed,
      itbis,
      creditNotes,
      pendingEcf,
    };
  }, [invoices]);

  // Totales en vivo del formulario
  const draftTotals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const line of lines) {
      const qty = Number(line.quantity || 0);
      const price = Number(line.unitPrice || 0);
      if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price < 0) continue;
      const lineSub = Math.round(qty * price * 100) / 100;
      const lineTax = Math.round(lineSub * TAX_RATE[line.taxCategory] * 100) / 100;
      subtotal += lineSub;
      tax += lineTax;
    }
    return {
      subtotal,
      tax,
      total: subtotal + tax,
    };
  }, [lines]);

  // Listado filtrado
  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      if (seriesFilter === 'B' && inv.eNcf.startsWith('E')) return false;
      if (seriesFilter === 'E' && !inv.eNcf.startsWith('E')) return false;
      if (!q) return true;
      return (
        inv.eNcf.toLowerCase().includes(q) ||
        (inv.buyerLegalName ?? 'consumidor final').toLowerCase().includes(q) ||
        (inv.buyerTaxId ?? '').toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter, seriesFilter]);

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const selectCatalogItem = (key: string, itemId: string) => {
    const found = items.find((i) => i.id === itemId);
    if (!found) {
      updateLine(key, { itemId: '' });
      return;
    }
    updateLine(key, {
      itemId: found.id,
      name: found.name,
      itemType: found.itemType,
      unitPrice: found.unitPrice,
      taxCategory: found.taxCategory,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    const validLines = lines.filter((l) => l.name.trim().length > 0 && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      onError('Agrega al menos una línea válida con descripción y cantidad mayor que 0.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiPost<InvoiceListRecord>('/v1/sales/invoices', {
        companyId,
        customerId: customerId || undefined,
        documentType: docType,
        currency: 'DOP',
        paymentType,
        notes: notes.trim() || undefined,
        lines: validLines.map((l) => ({
          itemId: l.itemId || undefined,
          name: l.name.trim(),
          itemType: l.itemType,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          taxCategory: l.taxCategory,
        })),
      });
      onSuccess(`Factura ${created.eNcf} emitida correctamente por ${rd(created.grandTotal)}.`);
      setLines([newLine()]);
      setCustomerId('');
      setNotes('');
      setShowComposer(false);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo emitir la factura.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreditNote = async (invoice: InvoiceListRecord) => {
    onError(null);
    onSuccess(null);
    try {
      const note = await apiPost<InvoiceListRecord>(`/v1/sales/invoices/${invoice.id}/credit-note`, {
        modificationCode: '1',
        reason: `Anulación de comprobante ${invoice.eNcf} desde Rubro Web`,
      });
      onSuccess(`Nota de crédito ${note.eNcf} emitida para ${invoice.eNcf}.`);
      await onReload();
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'No se pudo emitir la nota de crédito (verifica que exista un rango B04/E34 activo).',
      );
    }
  };

  const handleTransmit = async (invoice: InvoiceListRecord) => {
    onError(null);
    onSuccess(null);
    setTransmittingId(invoice.id);
    try {
      await apiPost(`/v1/fiscal/invoices/${invoice.id}/transmit`, {});
      onSuccess(`e-CF ${invoice.eNcf} firmado y enviado a la DGII.`);
      await onReload();
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'No se pudo transmitir el e-CF (verifica certificado digital y credenciales DGII).',
      );
    } finally {
      setTransmittingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Facturado neto</div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900">{rd(stats.billed)}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            {stats.count} comprobante{stats.count === 1 ? '' : 's'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">ITBIS facturado</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-700">{rd(stats.itbis)}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Neto de notas de crédito</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Pendientes DGII</div>
          <div className="mt-1 font-mono text-lg font-bold text-amber-700">{stats.pendingEcf}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">e-CF por firmar o transmitir</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Notas de crédito</div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-800">{stats.creditNotes}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Comprobantes B04 / E34</div>
        </div>
      </div>

      {/* Barra de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar NCF, cliente o RNC…"
            className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={seriesFilter}
            onChange={(e) => setSeriesFilter(e.target.value as 'ALL' | 'B' | 'E')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            aria-label="Filtrar por serie"
          >
            <option value="ALL">Todas las series</option>
            <option value="B">Serie B (Tradicional)</option>
            <option value="E">Serie E (e-CF)</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            aria-label="Filtrar por estado"
          >
            <option value="ALL">Todos los estados</option>
            <option value="ACCEPTED">Aceptadas</option>
            <option value="ISSUED_PENDING_DGII">Pendientes DGII</option>
            <option value="REJECTED">Rechazadas</option>
            <option value="VOIDED">Anuladas</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowComposer((v) => !v)}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-xs transition ${
            showComposer
              ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {showComposer ? 'Cerrar formulario' : '+ Nueva factura'}
        </button>
      </div>

      {/* Emisión multi-línea */}
      {showComposer && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Emitir nueva factura</h3>
              <p className="text-[11px] text-slate-600">
                Requiere un rango fiscal activo en{' '}
                <Link href="/fiscal" className="font-semibold text-emerald-700 underline">
                  Fiscal y DGII → Secuencias y padrón RNC
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Cliente</span>
              <select
                value={customerId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCustomerId(nextId);
                  const cust = customers.find((c) => c.id === nextId);
                  const isElectronic = docType.startsWith('E');
                  setDocType(
                    docTypeForClassification(
                      cust?.fiscalClassification ?? 'FINAL_CONSUMER',
                      isElectronic,
                    ),
                  );
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Consumidor final (sin cliente)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.legalName} {c.taxId ? `(${c.taxId})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Tipo de comprobante</span>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {INVOICE_TYPES.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Condición de venta</span>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as '1' | '2')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="1">Contado</option>
                <option value="2">Crédito</option>
              </select>
            </label>
          </div>

          {/* Líneas */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Líneas de factura</span>
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, newLine()])}
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                + Agregar línea
              </button>
            </div>

            {lines.map((line, index) => {
              const lineSub = Math.round(Number(line.quantity || 0) * Number(line.unitPrice || 0) * 100) / 100;
              const lineTax = Math.round(lineSub * TAX_RATE[line.taxCategory] * 100) / 100;
              return (
                <div
                  key={line.key}
                  className="grid gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-medium text-slate-500">Catálogo</label>
                    <select
                      value={line.itemId}
                      onChange={(e) => selectCatalogItem(line.key, e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">Manual</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.sku} — {it.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-medium text-slate-500">
                      Descripción #{index + 1} *
                    </label>
                    <input
                      required
                      value={line.name}
                      onChange={(e) => updateLine(line.key, { name: e.target.value })}
                      placeholder="Producto o servicio"
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-medium text-slate-500">Cant.</label>
                    <input
                      required
                      type="number"
                      min="0.01"
                      step="any"
                      value={line.quantity}
                      onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-medium text-slate-500">Precio (RD$)</label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) => updateLine(line.key, { unitPrice: e.target.value })}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-medium text-slate-500">ITBIS</label>
                    <select
                      value={line.taxCategory}
                      onChange={(e) =>
                        updateLine(line.key, {
                          taxCategory: e.target.value as DraftLine['taxCategory'],
                        })
                      }
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="STANDARD">18%</option>
                      <option value="REDUCED">16%</option>
                      <option value="ZERO">0%</option>
                      <option value="EXEMPT">Exento</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                    <span className="font-mono text-[11px] font-semibold text-slate-700 sm:hidden">
                      {rd(lineSub + lineTax)}
                    </span>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                        className="rounded border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                        title="Quitar línea"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 border-t border-emerald-200/70 pt-3 sm:flex-row sm:items-end sm:justify-between">
            <label className="block flex-1 sm:max-w-md">
              <span className="text-xs font-medium text-slate-700">Observaciones (opcional)</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Referencia, orden de compra, condiciones…"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <div className="space-y-0.5 text-right font-mono text-xs text-slate-700">
                <div>
                  Subtotal: <strong>{rd(draftTotals.subtotal)}</strong>
                </div>
                <div>
                  ITBIS: <strong>{rd(draftTotals.tax)}</strong>
                </div>
                <div className="text-sm font-bold text-slate-900">
                  Total a emitir: {rd(draftTotals.total)}
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? 'Emitiendo…' : `Emitir ${docType}`}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabla de facturas */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Comprobante</th>
              <th className="px-3 py-2.5 font-semibold">Cliente</th>
              <th className="px-3 py-2.5 font-semibold">Estado</th>
              <th className="px-3 py-2.5 text-right font-semibold">ITBIS</th>
              <th className="px-3 py-2.5 text-right font-semibold">Total</th>
              <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                  {invoices.length === 0
                    ? 'Aún no hay facturas emitidas. Usa "+ Nueva factura" para crear la primera.'
                    : 'No hay comprobantes que coincidan con el filtro actual.'}
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => {
                const isCreditNote = inv.documentType === 'B04' || inv.documentType === 'E34';
                const statusInfo = STATUS_META[inv.status] ?? {
                  label: inv.status,
                  tone: 'info' as const,
                };
                const canTransmit =
                  inv.eNcf.startsWith('E') && inv.status === 'ISSUED_PENDING_DGII';

                return (
                  <tr key={inv.id} className="text-slate-700 transition-colors hover:bg-slate-50">
                    <td className="px-3 py-2.5">
                      <div className="font-mono text-[11px] font-bold text-slate-900">
                        {inv.eNcf}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {inv.eNcf.startsWith('E') ? 'e-CF' : 'Serie B'} · {inv.issueDate.slice(0, 10)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900">
                        {inv.buyerLegalName ?? 'Consumidor final'}
                      </div>
                      {inv.buyerTaxId && (
                        <div className="font-mono text-[10px] text-slate-400">{inv.buyerTaxId}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                      {rd(inv.taxTotal ?? 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                      {inv.currency === 'DOP' ? rd(inv.grandTotal) : `${inv.currency} $${inv.grandTotal}`}
                    </td>
                    <td className="space-x-1.5 whitespace-nowrap px-3 py-2.5 text-right">
                      <a
                        href={apiUrl(`/v1/sales/invoices/${inv.id}/pdf`)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        PDF
                      </a>
                      {canTransmit && (
                        <button
                          type="button"
                          disabled={transmittingId === inv.id}
                          onClick={() => void handleTransmit(inv)}
                          className="rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                        >
                          {transmittingId === inv.id ? 'Enviando…' : 'Enviar DGII'}
                        </button>
                      )}
                      {!isCreditNote && inv.status !== 'VOIDED' && (
                        <button
                          type="button"
                          onClick={() => void handleCreditNote(inv)}
                          className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                        >
                          Nota Crédito
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
