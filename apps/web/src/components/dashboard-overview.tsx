'use client';

import { InvoiceDownload } from './invoice-download';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '../lib/api';
import { useAuthSession } from './auth-gate';

interface InvoiceSummary {
  id: string;
  documentType: string;
  eNcf: string;
  buyerLegalName?: string;
  status: string;
  currency: string;
  grandTotal: string;
  taxTotal?: string;
  issueDate: string;
}

interface SequenceSummary {
  id: string;
  documentType: string;
  prefix?: string;
  rangeStart?: number;
  rangeEnd?: number;
  currentNumber?: number;
  remaining?: number;
  isActive?: boolean;
  isLowStock?: boolean;
}

interface DashboardData {
  customersCount: number | null;
  itemsCount: number | null;
  warehousesCount: number | null;
  taxpayersCount: number | null;
  invoicesUnavailable?: boolean;
  sequencesUnavailable?: boolean;
  invoices: InvoiceSummary[];
  sequences: SequenceSummary[];
}

const STATUS_BADGE: Record<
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

const QUICK_MODULES = [
  {
    href: '/pos',
    group: 'Ventas',
    title: 'Punto de venta',
    desc: 'Cobro rápido, pagos mixtos, devoluciones y tickets 58/80 mm.',
    posOnly: true,
  },
  {
    href: '/ventas?tab=invoices',
    group: 'Ventas',
    title: 'Facturación',
    desc: 'Emisión multi-línea Serie B / e-CF, PDF, notas de crédito y envío DGII.',
    posOnly: false,
  },
  {
    href: '/productos',
    group: 'Inventario',
    title: 'Productos y servicios',
    desc: 'Catálogo comercial, categorías, precios e inventario disponible.',
    posOnly: false,
  },
  {
    href: '/compras?tab=orders',
    group: 'Compras',
    title: 'Órdenes de compra',
    desc: 'Aprobación, recepción y cotejo de 3 vías con proveedores.',
    posOnly: false,
  },
  {
    href: '/backoffice?tab=accounting',
    group: 'Finanzas',
    title: 'Contabilidad',
    desc: 'Catálogo de cuentas y libro diario de partida doble.',
    posOnly: false,
  },
  {
    href: '/operaciones?tab=dgii',
    group: 'Fiscal y DGII',
    title: 'Reportes 606–609',
    desc: 'Exportación TXT de compras, ventas y anulaciones desde PostgreSQL.',
    posOnly: false,
  },
] as const;

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rd = (value: number | string) => `RD$${fmtMoney.format(Number(value || 0))}`;

function computeRemaining(seq: SequenceSummary): number | null {
  if (typeof seq.remaining === 'number') return seq.remaining;
  if (typeof seq.rangeEnd === 'number' && typeof seq.currentNumber === 'number') {
    return Math.max(0, seq.rangeEnd - seq.currentNumber + 1);
  }
  return null;
}

export function DashboardOverview() {
  const { session, companyId } = useAuthSession();
  const resolvedCompanyId = companyId || 'default-company';
  const canUsePos = ['OWNER', 'ADMIN', 'CASHIER'].includes(session?.role ?? '');

  const [data, setData] = useState<DashboardData>({
    customersCount: null,
    itemsCount: null,
    warehousesCount: null,
    taxpayersCount: null,
    invoices: [],
    sequences: [],
  });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const q = `companyId=${encodeURIComponent(resolvedCompanyId)}`;
    const [cust, inv, items, sync, wh, seq] = await Promise.allSettled([
      apiGet<unknown[]>(`/v1/customers?${q}`),
      apiGet<InvoiceSummary[]>(`/v1/sales/invoices?${q}`),
      apiGet<unknown[]>(`/v1/items?${q}`),
      apiGet<{ totalCount: number }>('/v1/fiscal/rnc/sync-status'),
      apiGet<unknown[]>(`/v1/inventory/warehouses?${q}`),
      apiGet<SequenceSummary[]>(`/v1/fiscal/sequences?${q}`),
    ]);
    setData({
      invoicesUnavailable: inv.status === 'rejected',
      sequencesUnavailable: seq.status === 'rejected',
      customersCount: cust.status === 'fulfilled' ? cust.value.length : null,
      itemsCount: items.status === 'fulfilled' ? items.value.length : null,
      warehousesCount: wh.status === 'fulfilled' ? wh.value.length : null,
      taxpayersCount: sync.status === 'fulfilled' ? sync.value.totalCount : null,
      invoices: inv.status === 'fulfilled' ? inv.value : [],
      sequences: seq.status === 'fulfilled' ? seq.value : [],
    });
    setLoading(false);
  }, [resolvedCompanyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => {
    let billedNet = 0;
    let itbisNet = 0;
    let pendingEcf = 0;
    for (const inv of data.invoices) {
      const isCN = inv.documentType === 'B04' || inv.documentType === 'E34';
      if (isCN) {
        billedNet -= Number(inv.grandTotal || 0);
        itbisNet -= Number(inv.taxTotal || 0);
      } else if (inv.status !== 'VOIDED') {
        billedNet += Number(inv.grandTotal || 0);
        itbisNet += Number(inv.taxTotal || 0);
      }
      if (inv.status === 'ISSUED_PENDING_DGII') pendingEcf += 1;
    }

    const lowSequences = data.sequences.filter((s) => {
      const rem = computeRemaining(s);
      return s.isActive !== false && (Boolean(s.isLowStock) || (rem !== null && rem <= 20));
    });

    return { billedNet, itbisNet, pendingEcf, lowSequences };
  }, [data]);

  const recentInvoices = useMemo(
    () =>
      [...data.invoices]
        .sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''))
        .slice(0, 5),
    [data.invoices],
  );

  const visibleModules = QUICK_MODULES.filter((m) => !m.posOnly || canUsePos);
  const todayLabel = new Intl.DateTimeFormat('es-DO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-6">
      {/* Encabezado ejecutivo */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[11px] font-medium capitalize text-slate-500">{todayLabel}</div>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Hola{session?.user?.name ? `, ${session.user.name.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Resumen operativo en vivo · Rubro ERP (República Dominicana)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canUsePos && (
            <Link
              href="/pos"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              Abrir POS
            </Link>
          )}
          <Link
            href="/ventas?tab=invoices"
            className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            + Nueva factura
          </Link>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </div>

      {/* Alertas operativas */}
      {(metrics.lowSequences.length > 0 || metrics.pendingEcf > 0 || data.taxpayersCount === 0) && (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.lowSequences.length > 0 && (
            <Link
              href="/fiscal"
              className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 transition hover:bg-amber-100"
            >
              <span>
                <strong>{metrics.lowSequences.length} rango(s) fiscal(es)</strong> por agotarse.
              </span>
              <span className="shrink-0 font-semibold">Revisar →</span>
            </Link>
          )}
          {metrics.pendingEcf > 0 && (
            <Link
              href="/ventas?tab=invoices"
              className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 transition hover:bg-sky-100"
            >
              <span>
                <strong>{metrics.pendingEcf} e-CF</strong> pendiente(s) de envío a DGII.
              </span>
              <span className="shrink-0 font-semibold">Ver →</span>
            </Link>
          )}
          {data.taxpayersCount === 0 && (
            <Link
              href="/fiscal"
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-xs text-slate-800 transition hover:bg-slate-200"
            >
              <span>Padrón RNC vacío. Descárgalo para validar clientes.</span>
              <span className="shrink-0 font-semibold">Sincronizar →</span>
            </Link>
          )}
        </div>
      )}

      {/* KPIs principales */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/ventas?tab=invoices"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Facturado neto
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900">
            {data.invoicesUnavailable ? '—' : rd(metrics.billedNet)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {data.invoicesUnavailable ? 'Facturación sin confirmar' :
              `${data.invoices.length} ${data.invoices.length === 1 ? 'comprobante emitido' : 'comprobantes emitidos'}`}
          </div>
        </Link>

        <Link
          href="/operaciones?tab=dgii"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            ITBIS facturado
          </div>
          <div className="mt-2 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {data.invoicesUnavailable ? '—' : rd(metrics.itbisNet)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Neto de notas de crédito · Ver 607
          </div>
        </Link>

        <Link
          href="/ventas?tab=customers"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Clientes y catálogo
          </div>
          <div className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {data.customersCount !== null ? data.customersCount.toLocaleString('es-DO') : '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {data.itemsCount ?? '—'} producto(s) · {data.warehousesCount ?? '—'} almacén(es)
          </div>
        </Link>

        <Link
          href="/fiscal"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Padrón RNC DGII
          </div>
          <div className="mt-2 text-xl font-bold tabular-nums text-sky-700">
            {data.taxpayersCount !== null ? data.taxpayersCount.toLocaleString('es-DO') : '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {data.sequencesUnavailable ? 'Rangos sin confirmar' : `${data.sequences.length} rango(s) fiscal(es) registrado(s)`}
          </div>
        </Link>
      </section>

      {/* Facturas recientes + Secuencias fiscales */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Últimas facturas</h2>
            <Link
              href="/ventas?tab=invoices"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Ver todas →
            </Link>
          </div>
          {recentInvoices.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              {data.invoicesUnavailable ? 'No se pudieron consultar las facturas. Pulsa Actualizar.' : 'Aún no hay facturas emitidas.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="pb-2 pr-2 font-semibold">Comprobante</th>
                    <th className="pb-2 pr-2 font-semibold">Cliente</th>
                    <th className="pb-2 pr-2 font-semibold">Estado</th>
                    <th className="pb-2 pr-2 text-right font-semibold">Total</th>
                    <th className="pb-2 text-right font-semibold">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentInvoices.map((inv) => {
                    const st = STATUS_BADGE[inv.status] ?? {
                      label: inv.status,
                      tone: 'info' as const,
                    };
                    return (
                      <tr key={inv.id} className="text-slate-700">
                        <td className="py-2 pr-2">
                          <div className="font-mono text-[11px] font-semibold text-slate-900">
                            {inv.eNcf}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {inv.issueDate.slice(0, 10)}
                          </div>
                        </td>
                        <td className="max-w-[180px] truncate py-2 pr-2">
                          {inv.buyerLegalName ?? 'Consumidor final'}
                        </td>
                        <td className="py-2 pr-2">
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                        <td className="py-2 pr-2 text-right font-mono font-semibold text-slate-900">
                          {inv.currency === 'DOP' ? rd(inv.grandTotal) : `${inv.currency} $${inv.grandTotal}`}
                        </td>
                        <td className="py-2 text-right">
                          <InvoiceDownload id={inv.id} number={inv.eNcf} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Secuencias fiscales</h2>
            <Link href="/fiscal" className="text-xs font-semibold text-emerald-700 hover:underline">
              Gestionar →
            </Link>
          </div>
          {data.sequences.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              {data.sequencesUnavailable ? 'No se pudieron consultar los rangos. Pulsa Actualizar.' : 'Sin rangos fiscales configurados.'}
            </div>
          ) : (
            <div className="space-y-3">
              {data.sequences.slice(0, 5).map((seq) => {
                const rem = computeRemaining(seq);
                const totalRange =
                  typeof seq.rangeEnd === 'number' && typeof seq.rangeStart === 'number'
                    ? Math.max(1, seq.rangeEnd - seq.rangeStart + 1)
                    : null;
                const usedPct =
                  totalRange && rem !== null
                    ? Math.min(100, Math.max(0, Math.round(((totalRange - rem) / totalRange) * 100)))
                    : 0;
                const isLow = Boolean(seq.isLowStock) || (rem !== null && rem <= 20);
                return (
                  <div key={seq.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-slate-900">
                        {seq.documentType}
                        {seq.prefix ? ` · ${seq.prefix}` : ''}
                      </span>
                      <Badge tone={rem === 0 ? 'danger' : isLow ? 'warning' : 'success'}>
                        {rem !== null ? `${rem} disp.` : 'Activa'}
                      </Badge>
                    </div>
                    {totalRange !== null && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${
                            rem === 0
                              ? 'bg-rose-500'
                              : isLow
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                          }`}
                          style={{ width: `${usedPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Accesos rápidos */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-800">Accesos rápidos</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleModules.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-400 hover:shadow-sm"
            >
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {card.group}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                  {card.title}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{card.desc}</p>
              </div>
              <div className="mt-3 text-xs font-semibold text-emerald-700 transition-transform group-hover:translate-x-0.5">
                Abrir →
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
