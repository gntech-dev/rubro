'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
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

export function PurchasingWorkspace() {
  const [tab, setTab] = useState<'orders' | 'bills'>('orders');
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [bills, setBills] = useState<SupplierBillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sup, po, b] = await Promise.all([
        apiGet<SupplierOption[]>('/v1/suppliers?companyId=default-company'),
        apiGet<PurchaseOrderRecord[]>('/v1/purchasing/orders?companyId=default-company'),
        apiGet<SupplierBillRecord[]>('/v1/purchasing/bills?companyId=default-company'),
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
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleApprove = async (id: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiPost(`/v1/purchasing/orders/${id}/approve`, {});
      setSuccessMsg('Orden de compra aprobada.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo aprobar la orden.');
    }
  };

  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.legalName ?? id.slice(0, 8);

  return (
    <Card
      title="Compras y Cotejo de 3 Vías"
      subtitle="Órdenes de compra, aprobación, recepciones y facturas de proveedor."
    >
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_PURCHASING_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'orders' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Órdenes de Compra ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bills')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'bills' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Facturas de Proveedor ({bills.length})
          </button>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {loading ? 'Cargando...' : 'Refrescar'}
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

      {tab === 'orders' ? (
        <div className="overflow-x-auto rounded border border-slate-200 text-xs">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2">Número</th>
                <th className="px-3 py-2">Proveedor</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    Sin órdenes de compra registradas.
                  </td>
                </tr>
              ) : (
                orders.map((po) => (
                  <tr key={po.id}>
                    <td className="px-3 py-2 font-mono">{po.poNumber}</td>
                    <td className="px-3 py-2">{supplierName(po.supplierId)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={po.status === 'APPROVED' ? 'success' : 'warning'}>
                        {po.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {po.currency} {po.grandTotal}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {po.status === 'PENDING_APPROVAL' ? (
                        <button
                          type="button"
                          onClick={() => void handleApprove(po.id)}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          Aprobar
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded border border-slate-200 text-xs">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2">NCF Proveedor</th>
                <th className="px-3 py-2">Proveedor</th>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2 text-right">Neto por pagar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    Sin facturas de proveedor registradas.
                  </td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-mono">{b.vendorFiscalSequence ?? '—'}</td>
                    <td className="px-3 py-2">{supplierName(b.supplierId)}</td>
                    <td className="px-3 py-2">{b.issueDate}</td>
                    <td className="px-3 py-2">
                      <Badge tone={b.status === 'MISMATCH_BLOCKED' ? 'warning' : 'info'}>
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{b.netPayable}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
