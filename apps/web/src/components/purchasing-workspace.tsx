'use client';

import { usePermission } from './auth-gate';

import { Badge, Card } from '@rubro/ui';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { useAuthSession } from './auth-gate';
import { QueryTabSync } from './query-tab-sync';

const VALID_PURCHASING_TABS = ['orders', 'bills'] as const;

interface SupplierOption {
  id: string;
  legalName: string;
}

interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  supplierId: string;
  status: string;
  currency: string;
  grandTotal: string;
  createdAt: string;
}

interface SupplierBillRecord {
  id: string;
  supplierId: string;
  vendorFiscalSequence?: string;
  status: string;
  netPayable: string;
  issueDate: string;
}

const ORDER_STATUS_META: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
  DRAFT: { label: 'Borrador', tone: 'neutral' },
  PENDING_APPROVAL: { label: 'Pendiente aprob.', tone: 'warning' },
  APPROVED: { label: 'Aprobada', tone: 'success' },
  PARTIALLY_RECEIVED: { label: 'Parcialmente rec.', tone: 'info' },
  RECEIVED: { label: 'Recibida', tone: 'success' },
  CANCELLED: { label: 'Cancelada', tone: 'danger' },
};

const BILL_STATUS_META: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
  PENDING_MATCH: { label: 'Pendiente cotejo', tone: 'info' },
  APPROVED_FOR_PAYMENT: { label: 'Aprobada pago', tone: 'success' },
  MISMATCH_BLOCKED: { label: 'Bloqueada cotejo', tone: 'danger' },
  PAID: { label: 'Pagada', tone: 'success' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
};

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rd = (value: string | number) => `RD$${fmtMoney.format(Number(value || 0))}`;

export function PurchasingWorkspace() {
  const canWrite = usePermission('purchasing:approve');
  const { companyId } = useAuthSession();
  const resolvedCompanyId = companyId || 'default-company';

  const [tab, setTab] = useState<'orders' | 'bills'>('orders');
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [bills, setBills] = useState<SupplierBillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const q = `companyId=${encodeURIComponent(resolvedCompanyId)}`;
      const [sup, po, b] = await Promise.all([
        apiGet<SupplierOption[]>(`/v1/suppliers?${q}`),
        apiGet<PurchaseOrderRecord[]>(`/v1/purchasing/orders?${q}`),
        apiGet<SupplierBillRecord[]>(`/v1/purchasing/bills?${q}`),
      ]);
      setSuppliers(sup);
      setOrders(po);
      setBills(b);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar compras.');
    } finally {
      setLoading(false);
    }
  }, [resolvedCompanyId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setStatusFilter('ALL');
    setSearch('');
  }, [tab]);

  const [approving, setApproving] = useState(false);
  const handleApprove = async (id: string) => {
    if (approving) return;
    setApproving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiPost(`/v1/purchasing/orders/${id}/approve`, {});
      setSuccessMsg('Orden de compra aprobada.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo aprobar la orden.');
    } finally {
      setApproving(false);
    }
  };

  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.legalName ?? id.slice(0, 8);

  const orderStats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let totalAmount = 0;
    for (const po of orders) {
      if (po.status === 'PENDING_APPROVAL') pending += 1;
      if (po.status === 'APPROVED' || po.status === 'RECEIVED' || po.status === 'PARTIALLY_RECEIVED') {
        approved += 1;
      }
      if (po.status !== 'CANCELLED') totalAmount += Number(po.grandTotal || 0);
    }
    return { total: orders.length, pending, approved, totalAmount };
  }, [orders]);

  const billStats = useMemo(() => {
    let blocked = 0;
    let payable = 0;
    let paid = 0;
    for (const b of bills) {
      if (b.status === 'MISMATCH_BLOCKED') blocked += 1;
      if (b.status === 'PAID') paid += 1;
      if (b.status !== 'PAID' && b.status !== 'CANCELLED') {
        payable += Number(b.netPayable || 0);
      }
    }
    return { total: bills.length, blocked, paid, payable };
  }, [bills]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((po) => {
      if (statusFilter !== 'ALL' && po.status !== statusFilter) return false;
      if (!q) return true;
      return [po.poNumber, supplierName(po.supplierId)].join(' ').toLowerCase().includes(q);
    });
  }, [orders, search, statusFilter, suppliers]);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (!q) return true;
      return [b.vendorFiscalSequence ?? '', supplierName(b.supplierId)]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [bills, search, statusFilter, suppliers]);

  const isBills = tab === 'bills';
  return (
    <Card
      title={isBills ? `Facturas de proveedores (${bills.length})` : `Órdenes de compra (${orders.length})`}
      subtitle={
        isBills
          ? 'Consulta y cotejo de 3 vías para facturas de compra.'
          : 'Aprobación y seguimiento de órdenes de compra.'
      }
    >
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_PURCHASING_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <Link
            href="/backoffice?tab=suppliers"
            className="font-medium text-emerald-700 hover:underline"
          >
            Gestionar proveedores →
          </Link>
          <Link
            href="/operaciones?tab=dgii"
            className="font-medium text-emerald-700 hover:underline"
          >
            Ver Formato 606 →
          </Link>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? 'Cargando…' : 'Refrescar'}
        </button>
      </div>

      {errorMsg && (
        <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {successMsg}
        </div>
      )}

      <div className="space-y-4">
        {/* KPIs */}
        {isBills ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Total facturas</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {billStats.total}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Compras registradas</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Por pagar</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">
                {rd(billStats.payable)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Saldo pendiente</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Bloqueadas cotejo</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-rose-700">
                {billStats.blocked}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Diferencia en 3 vías</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Pagadas</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                {billStats.paid}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Liquidadas</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Total órdenes</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {orderStats.total}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Histórico de compras</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Pendientes aprob.</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-amber-700">
                {orderStats.pending}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Requieren autorización</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Aprobadas / Rec.</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                {orderStats.approved}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">En curso o completas</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Monto comprometido</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                {rd(orderStats.totalAmount)}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Activas (sin canceladas)</div>
            </div>
          </div>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBills ? 'Buscar NCF o proveedor…' : 'Buscar número OC o proveedor…'}
            className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            aria-label="Filtrar por estado"
          >
            <option value="ALL">Todos los estados</option>
            {isBills
              ? Object.entries(BILL_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))
              : Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
          </select>
        </div>

        {/* Tabla */}
        {!isBills ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white text-xs">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Número</th>
                  <th className="px-3 py-2.5 font-semibold">Proveedor</th>
                  <th className="px-3 py-2.5 font-semibold">Estado</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                      {orders.length === 0
                        ? 'Sin órdenes de compra registradas.'
                        : 'No hay órdenes que coincidan con el filtro.'}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((po) => {
                    const meta = ORDER_STATUS_META[po.status] ?? {
                      label: po.status,
                      tone: 'neutral' as const,
                    };
                    return (
                      <tr key={po.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-bold text-slate-900">{po.poNumber}</div>
                          <div className="text-[10px] text-slate-400">
                            {po.createdAt.slice(0, 10)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-800">
                          {supplierName(po.supplierId)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                          {po.currency === 'DOP' ? rd(po.grandTotal) : `${po.currency} ${po.grandTotal}`}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {po.status === 'PENDING_APPROVAL' ? (
                            <button
                              type="button"
                              disabled={approving}
                              hidden={!canWrite} onClick={() => void handleApprove(po.id)}
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              Aprobar
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white text-xs">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">NCF Proveedor</th>
                  <th className="px-3 py-2.5 font-semibold">Proveedor</th>
                  <th className="px-3 py-2.5 font-semibold">Fecha</th>
                  <th className="px-3 py-2.5 font-semibold">Estado</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Neto por pagar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBills.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                      {bills.length === 0
                        ? 'Sin facturas de proveedor registradas.'
                        : 'No hay facturas que coincidan con el filtro.'}
                    </td>
                  </tr>
                ) : (
                  filteredBills.map((b) => {
                    const meta = BILL_STATUS_META[b.status] ?? {
                      label: b.status,
                      tone: 'info' as const,
                    };
                    return (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                          {b.vendorFiscalSequence ?? '—'}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-800">
                          {supplierName(b.supplierId)}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{b.issueDate.slice(0, 10)}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                          {rd(b.netPayable)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
