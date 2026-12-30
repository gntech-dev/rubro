'use client';

import { Badge } from '@rubro/ui';
import { useMemo, useState } from 'react';
import { apiPost } from '../lib/api';

export interface AccountRow {
  id: string;
  code: string;
  name: string;
  category: string;
  normalBalance: string;
}

export interface JournalEntryRow {
  id: string;
  entryNumber: string;
  entryDate?: string;
  description: string;
  totalDebit: string;
  totalCredit: string;
}

const CATEGORY_META: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
  ASSET: { label: 'Activo', tone: 'info' },
  LIABILITY: { label: 'Pasivo', tone: 'warning' },
  EQUITY: { label: 'Patrimonio', tone: 'neutral' },
  REVENUE: { label: 'Ingreso', tone: 'success' },
  EXPENSE: { label: 'Gasto', tone: 'danger' },
};

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rd = (value: string | number) => `RD$${fmtMoney.format(Number(value || 0))}`;

export function AccountingPanel({
  companyId,
  accounts,
  entries,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  accounts: AccountRow[];
  entries: JournalEntryRow[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [seeding, setSeeding] = useState(false);

  const stats = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    for (const e of entries) {
      totalDebit += Number(e.totalDebit || 0);
      totalCredit += Number(e.totalCredit || 0);
    }
    return {
      accountsCount: accounts.length,
      entriesCount: entries.length,
      totalDebit,
      totalCredit,
      balanced: Math.abs(totalDebit - totalCredit) < 0.01,
    };
  }, [accounts, entries]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (catFilter !== 'ALL' && a.category !== catFilter) return false;
      if (!q) return true;
      return [a.code, a.name, a.category].join(' ').toLowerCase().includes(q);
    });
  }, [accounts, catFilter, search]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      [e.entryNumber, e.description].join(' ').toLowerCase().includes(q),
    );
  }, [entries, search]);

  const handleSeedAccounts = async () => {
    onError(null);
    onSuccess(null);
    setSeeding(true);
    try {
      await apiPost('/v1/accounting/accounts/seed-standard', { companyId });
      onSuccess('Catálogo contable estándar PyME RD inicializado.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo inicializar el catálogo contable.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Cuentas contables</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {stats.accountsCount}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Catálogo PyME RD</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Asientos</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {stats.entriesCount}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            {stats.balanced ? 'Partida doble cuadrada' : 'Revisar diferencia'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total débitos</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {rd(stats.totalDebit)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Libro diario</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total créditos</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-sky-700">
            {rd(stats.totalCredit)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Libro diario</div>
        </div>
      </div>

      {/* Filtros y acción */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar código, cuenta o asiento…"
            className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filtrar por categoría contable"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Todas las categorías</option>
            {Object.entries(CATEGORY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={seeding}
          onClick={() => void handleSeedAccounts()}
          className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {seeding ? 'Inicializando…' : 'Inicializar catálogo RD'}
        </button>
      </div>

      {/* Tablas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            Catálogo de cuentas ({filteredAccounts.length})
          </div>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Código</th>
                  <th className="px-3 py-2 font-semibold">Nombre</th>
                  <th className="px-3 py-2 font-semibold">Tipo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-slate-400">
                      {accounts.length === 0
                        ? 'Haz clic en "Inicializar catálogo RD".'
                        : 'No hay cuentas que coincidan con el filtro.'}
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((a) => {
                    const meta = CATEGORY_META[a.category] ?? {
                      label: a.category,
                      tone: 'neutral' as const,
                    };
                    return (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-700">
                          {a.code}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">{a.name}</td>
                        <td className="px-3 py-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            Libro Diario ({filteredEntries.length})
          </div>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Asiento</th>
                  <th className="px-3 py-2 font-semibold">Descripción</th>
                  <th className="px-3 py-2 text-right font-semibold">Débito / Crédito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-slate-400">
                      Sin asientos registrados todavía.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-semibold text-slate-900">
                          {entry.entryNumber}
                        </div>
                        {entry.entryDate && (
                          <div className="text-[10px] text-slate-400">
                            {entry.entryDate.slice(0, 10)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{entry.description}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[11px] text-slate-800">
                        <div>{rd(entry.totalDebit)}</div>
                        <div className="text-slate-400">{rd(entry.totalCredit)}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
