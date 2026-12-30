'use client';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiGet } from '../lib/api';

interface DashboardCounts {
  customers: number | null;
  invoices: number | null;
  items: number | null;
  taxpayers: number | null;
  warehouses: number | null;
  sequences: number | null;
}

const ACTION_CARDS = [
  {
    href: '/ventas',
    title: 'Ventas y Clientes',
    desc: 'Emite facturas NCF / e-CF, gestiona tu catálogo y consulta clientes.',
    tag: 'Operación diaria',
  },
  {
    href: '/fiscal',
    title: 'Fiscal y DGII',
    desc: 'Administra rangos manuales Serie B / E y sincroniza el padrón RNC.',
    tag: 'Cumplimiento',
  },
  {
    href: '/operaciones',
    title: 'Inventario y Pagos',
    desc: 'Controla almacenes, Kárdex, cuentas bancarias y formatos 606–609.',
    tag: 'Operación diaria',
  },
  {
    href: '/backoffice',
    title: 'Back-Office',
    desc: 'Proveedores, empleados, nómina RD (TSS/INFOTEP/ISR) y contabilidad.',
    tag: 'Administración',
  },
] as const;

export function DashboardOverview() {
  const [counts, setCounts] = useState<DashboardCounts>({
    customers: null,
    invoices: null,
    items: null,
    taxpayers: null,
    warehouses: null,
    sequences: null,
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [cust, inv, items, sync, wh, seq] = await Promise.allSettled([
        apiGet<unknown[]>('/v1/customers?companyId=default-company'),
        apiGet<unknown[]>('/v1/sales/invoices?companyId=default-company'),
        apiGet<unknown[]>('/v1/items?companyId=default-company'),
        apiGet<{ totalCount: number }>('/v1/fiscal/rnc/sync-status'),
        apiGet<unknown[]>('/v1/inventory/warehouses?companyId=default-company'),
        apiGet<unknown[]>('/v1/fiscal/sequences?companyId=default-company'),
      ]);
      if (!active) return;
      setCounts({
        customers: cust.status === 'fulfilled' ? cust.value.length : null,
        invoices: inv.status === 'fulfilled' ? inv.value.length : null,
        items: items.status === 'fulfilled' ? items.value.length : null,
        taxpayers: sync.status === 'fulfilled' ? sync.value.totalCount : null,
        warehouses: wh.status === 'fulfilled' ? wh.value.length : null,
        sequences: seq.status === 'fulfilled' ? seq.value.length : null,
      });
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const kpis = [
    {
      label: 'Facturas emitidas',
      value: counts.invoices,
      hint: 'NCF Serie B / e-CF',
      href: '/ventas',
      accent: 'text-emerald-700',
    },
    {
      label: 'Clientes activos',
      value: counts.customers,
      hint: 'Con RNC / Cédula validado',
      href: '/ventas',
      accent: 'text-slate-900',
    },
    {
      label: 'Contribuyentes DGII',
      value: counts.taxpayers,
      hint: 'Solo activos en padrón local',
      href: '/fiscal',
      accent: 'text-sky-700',
    },
    {
      label: 'Rangos fiscales',
      value: counts.sequences,
      hint: `${counts.items ?? '—'} artículos · ${counts.warehouses ?? '—'} almacenes`,
      href: '/fiscal',
      accent: 'text-slate-900',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Panel Principal</h1>
          <p className="mt-1 text-xs text-slate-500">
            Estado en vivo de tu empresa en Rubro ERP · República Dominicana.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/ventas"
            className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            + Nueva factura
          </Link>
          <Link
            href="/fiscal"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Sincronizar RNC
          </Link>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Link
            key={kpi.label}
            href={kpi.href}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
          >
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              {kpi.label}
            </div>
            <div className={`mt-2 text-2xl font-bold tabular-nums ${kpi.accent}`}>
              {kpi.value !== null ? kpi.value.toLocaleString() : '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{kpi.hint}</div>
          </Link>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-800">Módulos operativos</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {ACTION_CARDS.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-400 hover:shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                    {card.title}
                  </div>
                  <Badge tone="info">{card.tag}</Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{card.desc}</p>
              </div>
              <div className="mt-4 text-xs font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
                Abrir módulo →
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
