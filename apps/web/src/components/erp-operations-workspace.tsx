'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { useAuthSession } from './auth-gate';
import { QueryTabSync } from './query-tab-sync';

type OperationsTab = 'inventory' | 'payments' | 'dgii';
const VALID_OPERATIONS_TABS: readonly OperationsTab[] = ['inventory', 'payments', 'dgii'];

const OPERATIONS_META: Record<OperationsTab, { title: string; subtitle: string }> = {
  inventory: {
    title: 'Existencias y almacenes',
    subtitle: 'Almacenes, existencias en tiempo real y Kárdex inmutable.',
  },
  payments: {
    title: 'Tesorería y pagos',
    subtitle: 'Cuentas bancarias, caja chica y registro de cobros y pagos.',
  },
  dgii: {
    title: 'Reportes fiscales DGII (606–609)',
    subtitle: 'Generación y descarga TXT de los formatos 606, 607, 608 y 609 desde datos reales.',
  },
};

interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
}

interface ItemOption {
  id: string;
  sku: string;
  name: string;
}

interface StockBalanceRecord {
  warehouseId: string;
  itemId: string;
  quantityOnHand: string;
  averageUnitCost: string;
  minStockLevel: string;
  belowMinimum: boolean;
}

interface InventoryLedgerRecord {
  id: string;
  warehouseId: string;
  itemId: string;
  movementType: string;
  quantityDelta: string;
  unitCostApplied: string;
  balanceQuantityAfter: string;
  notes?: string;
  createdAt: string;
}

interface TreasuryAccountRecord {
  id: string;
  code: string;
  name: string;
  accountType: 'BANK' | 'PETTY_CASH';
  bankName?: string;
  currency: 'DOP' | 'USD';
  currentBalance: string;
}

interface PaymentRecord {
  id: string;
  paymentNumber: string;
  direction: 'INCOMING' | 'OUTGOING';
  method: string;
  currency: 'DOP' | 'USD';
  amount: string;
  paymentDate: string;
  reference?: string;
  status: string;
}

interface DgiiReportResponse {
  format?: string;
  period?: string;
  filename?: string;
  recordCount?: number;
  excludedEcfCount?: number;
  headerLine?: string;
  txtContent?: string;
  content?: string;
  lines?: string[];
  totals?: Record<string, string | number>;
}

function defaultPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}${m}`;
}

export function ErpOperationsWorkspace() {
  const { companyId } = useAuthSession();
  const resolvedCompanyId = companyId || 'default-company';
  const [tab, setTab] = useState<OperationsTab>('inventory');
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [balances, setBalances] = useState<StockBalanceRecord[]>([]);
  const [kardex, setKardex] = useState<InventoryLedgerRecord[]>([]);
  const [accounts, setAccounts] = useState<TreasuryAccountRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form almacén
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');

  // Form ajuste inventario
  const [adjWhId, setAdjWhId] = useState('');
  const [adjItemId, setAdjItemId] = useState('');
  const [adjType, setAdjType] = useState<'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT'>('ADJUSTMENT_IN');
  const [adjQty, setAdjQty] = useState('10');
  const [adjCost, setAdjCost] = useState('100.00');
  const [adjReason, setAdjReason] = useState('Inventario inicial / conteo físico');

  // Form cuenta tesorería
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'BANK' | 'PETTY_CASH'>('BANK');
  const [accBank, setAccBank] = useState('Banco Popular');
  const [accCurrency, setAccCurrency] = useState<'DOP' | 'USD'>('DOP');
  const [accOpening, setAccOpening] = useState('0.00');

  // Form pago
  const [payAccId, setPayAccId] = useState('');
  const [payDir, setPayDir] = useState<'INCOMING' | 'OUTGOING'>('INCOMING');
  const [payMethod, setPayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHECK'>(
    'BANK_TRANSFER',
  );
  const [payAmount, setPayAmount] = useState('5000.00');
  const [payRef, setPayRef] = useState('');

  // Reportes DGII
  const [period, setPeriod] = useState(defaultPeriod);
  const [reportType, setReportType] = useState<'606' | '607' | '608' | '609'>('607');
  const [reportResult, setReportResult] = useState<DgiiReportResponse | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [whData, itemData, balData, kardexData, accData, payData] = await Promise.all([
        apiGet<WarehouseRecord[]>('/v1/inventory/warehouses?companyId=default-company'),
        apiGet<ItemOption[]>('/v1/items?companyId=default-company'),
        apiGet<StockBalanceRecord[]>('/v1/inventory/balances?companyId=default-company'),
        apiGet<InventoryLedgerRecord[]>('/v1/inventory/kardex'),
        apiGet<TreasuryAccountRecord[]>('/v1/payments/accounts?companyId=default-company'),
        apiGet<PaymentRecord[]>('/v1/payments?companyId=default-company'),
      ]);
      setWarehouses(whData);
      setItems(itemData);
      setBalances(balData);
      setKardex(kardexData);
      setAccounts(accData);
      setPayments(payData);
      if (whData.length > 0 && !adjWhId) setAdjWhId(whData[0]!.id);
      if (itemData.length > 0 && !adjItemId) setAdjItemId(itemData[0]!.id);
      if (accData.length > 0 && !payAccId) setPayAccId(accData[0]!.id);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar operación ERP.');
    } finally {
      setLoading(false);
    }
  }, [adjWhId, adjItemId, payAccId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const created = await apiPost<WarehouseRecord>('/v1/inventory/warehouses', {
        companyId: 'default-company',
        code: whCode,
        name: whName,
        isDefault: warehouses.length === 0,
      });
      setWhCode('');
      setWhName('');
      setAdjWhId(created.id);
      setSuccessMsg(`Almacén "${created.name}" (${created.code}) guardado en PostgreSQL.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear el almacén.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiPost('/v1/inventory/adjustments', {
        companyId: 'default-company',
        warehouseId: adjWhId,
        itemId: adjItemId,
        movementType: adjType,
        quantity: adjQty,
        unitCost: adjType === 'ADJUSTMENT_IN' ? adjCost : undefined,
        reason: adjReason,
      });
      setSuccessMsg('Movimiento registrado en Kárdex y existencia actualizada en PostgreSQL.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar el ajuste.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const created = await apiPost<TreasuryAccountRecord>('/v1/payments/accounts', {
        companyId: 'default-company',
        code: accCode,
        name: accName,
        accountType: accType,
        bankName: accType === 'BANK' ? accBank : undefined,
        currency: accCurrency,
        openingBalance: accOpening,
      });
      setAccCode('');
      setAccName('');
      setPayAccId(created.id);
      setSuccessMsg(`Cuenta "${created.name}" creada en PostgreSQL.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const created = await apiPost<PaymentRecord>('/v1/payments', {
        companyId: 'default-company',
        treasuryAccountId: payAccId,
        direction: payDir,
        method: payMethod,
        currency: accounts.find((a) => a.id === payAccId)?.currency ?? 'DOP',
        amount: payAmount,
        paymentDate: new Date().toISOString().slice(0, 10),
        reference: payRef.trim() || undefined,
        isAdvance: true,
        allocations: [],
      });
      setPayRef('');
      setSuccessMsg(
        `Movimiento ${created.paymentNumber} (${created.direction}) guardado y saldo bancario actualizado.`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateReport = useCallback(async (type = reportType, targetPeriod = period) => {
    if (targetPeriod.length !== 6) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setReportLoading(true);
    try {
      const extra = type === '607' ? '&includeEcf=true' : '';
      const data = await apiGet<DgiiReportResponse>(
        `/v1/fiscal/reports/${type}?companyId=${encodeURIComponent(resolvedCompanyId)}&period=${encodeURIComponent(targetPeriod)}${extra}`,
      );
      setReportResult(data);
    } catch (err) {
      setReportResult(null);
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar el reporte DGII.');
    } finally {
      setReportLoading(false);
    }
  }, [reportType, period, resolvedCompanyId]);

  useEffect(() => {
    if (tab === 'dgii' && period.length === 6) {
      void handleGenerateReport(reportType, period);
    }
  }, [tab, reportType, period, handleGenerateReport]);

  const downloadReportTxt = () => {
    if (!reportResult) return;
    const text =
      reportResult.txtContent ??
      reportResult.content ??
      (Array.isArray(reportResult.lines) ? reportResult.lines.join('\n') : JSON.stringify(reportResult, null, 2));
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = reportResult.filename ?? `DGII_${reportType}_${period}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const warehouseName = (id: string) => warehouses.find((w) => w.id === id)?.name ?? id.slice(0, 8);
  const itemName = (id: string) => items.find((i) => i.id === id)?.name ?? id.slice(0, 8);

  return (
    <Card
      title={OPERATIONS_META[tab].title}
      subtitle={OPERATIONS_META[tab].subtitle}
    >
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_OPERATIONS_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => (tab === 'dgii' ? void handleGenerateReport() : void loadAll())}
          disabled={tab === 'dgii' ? reportLoading : loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {(tab === 'dgii' ? reportLoading : loading) ? 'Cargando...' : 'Refrescar'}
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

      {tab === 'inventory' && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <form
              onSubmit={handleCreateWarehouse}
              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
            >
              <div className="font-semibold text-slate-800">Nuevo Almacén</div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  placeholder="Código (ALM-1)"
                  value={whCode}
                  onChange={(e) => setWhCode(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                />
                <input
                  required
                  placeholder="Nombre del almacén"
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Guardar almacén
              </button>
            </form>

            <form
              onSubmit={handleAdjustStock}
              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
            >
              <div className="font-semibold text-slate-800">Ajuste de Inventario (Kárdex)</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  required
                  value={adjWhId}
                  onChange={(e) => setAdjWhId(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="">Almacén...</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={adjItemId}
                  onChange={(e) => setAdjItemId(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="">Artículo...</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.sku} — {i.name}
                    </option>
                  ))}
                </select>
                <select
                  value={adjType}
                  onChange={(e) =>
                    setAdjType(e.target.value as 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT')
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="ADJUSTMENT_IN">Entrada (+)</option>
                  <option value="ADJUSTMENT_OUT">Salida (-)</option>
                </select>
                <div className="flex gap-2">
                  <input
                    required
                    placeholder="Cant."
                    value={adjQty}
                    onChange={(e) => setAdjQty(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                  {adjType === 'ADJUSTMENT_IN' && (
                    <input
                      required
                      placeholder="Costo"
                      value={adjCost}
                      onChange={(e) => setAdjCost(e.target.value)}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  required
                  placeholder="Motivo del ajuste"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="flex-1 rounded border border-slate-300 bg-white px-2 py-1.5"
                />
                <button
                  type="submit"
                  disabled={submitting || !adjWhId || !adjItemId}
                  className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Registrar
                </button>
              </div>
            </form>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-700">
                Existencias actuales ({balances.length})
              </div>
              <div className="overflow-x-auto rounded border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2 py-1.5">Almacén</th>
                      <th className="px-2 py-1.5">Artículo</th>
                      <th className="px-2 py-1.5 text-right">Stock</th>
                      <th className="px-2 py-1.5 text-right">Costo prom.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {balances.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-2 py-3 text-center text-slate-400">
                          Sin existencias registradas.
                        </td>
                      </tr>
                    ) : (
                      balances.map((b) => (
                        <tr key={`${b.warehouseId}-${b.itemId}`}>
                          <td className="px-2 py-1.5">{warehouseName(b.warehouseId)}</td>
                          <td className="px-2 py-1.5">{itemName(b.itemId)}</td>
                          <td className="px-2 py-1.5 text-right font-mono">
                            {b.quantityOnHand}{' '}
                            {b.belowMinimum && <Badge tone="warning">Bajo</Badge>}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono">{b.averageUnitCost}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-700">
                Últimos movimientos Kárdex ({kardex.length})
              </div>
              <div className="overflow-x-auto rounded border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2 py-1.5">Tipo</th>
                      <th className="px-2 py-1.5">Artículo</th>
                      <th className="px-2 py-1.5 text-right">Delta</th>
                      <th className="px-2 py-1.5 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kardex.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-2 py-3 text-center text-slate-400">
                          Sin movimientos en Kárdex.
                        </td>
                      </tr>
                    ) : (
                      kardex.slice(0, 10).map((entry) => (
                        <tr key={entry.id}>
                          <td className="px-2 py-1.5 font-mono text-[11px]">{entry.movementType}</td>
                          <td className="px-2 py-1.5">{itemName(entry.itemId)}</td>
                          <td className="px-2 py-1.5 text-right font-mono">{entry.quantityDelta}</td>
                          <td className="px-2 py-1.5 text-right font-mono">
                            {entry.balanceQuantityAfter}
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
      )}

      {tab === 'payments' && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <form
              onSubmit={handleCreateAccount}
              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
            >
              <div className="font-semibold text-slate-800">Nueva Cuenta / Caja Chica</div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  placeholder="Código (BPD-1)"
                  value={accCode}
                  onChange={(e) => setAccCode(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                />
                <input
                  required
                  placeholder="Nombre cuenta"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5"
                />
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as 'BANK' | 'PETTY_CASH')}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="BANK">Banco</option>
                  <option value="PETTY_CASH">Caja Chica</option>
                </select>
                <select
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value as 'DOP' | 'USD')}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="DOP">DOP</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  placeholder="Saldo inicial"
                  value={accOpening}
                  onChange={(e) => setAccOpening(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                />
              </div>
              <div className="flex gap-2">
                {accType === 'BANK' && (
                  <input
                    placeholder="Banco (Popular, Reservas...)"
                    value={accBank}
                    onChange={(e) => setAccBank(e.target.value)}
                    className="flex-1 rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Crear cuenta
                </button>
              </div>
            </form>

            <form
              onSubmit={handleRecordPayment}
              className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
            >
              <div className="font-semibold text-slate-800">Registrar Cobro o Pago</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  required
                  value={payAccId}
                  onChange={(e) => setPayAccId(e.target.value)}
                  className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="">Cuenta de tesorería...</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name} ({a.currency} {a.currentBalance})
                    </option>
                  ))}
                </select>
                <select
                  value={payDir}
                  onChange={(e) => setPayDir(e.target.value as 'INCOMING' | 'OUTGOING')}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="INCOMING">Cobro (Entrada)</option>
                  <option value="OUTGOING">Pago (Salida)</option>
                </select>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'CHECK')
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="BANK_TRANSFER">Transferencia</option>
                  <option value="CASH">Efectivo</option>
                  <option value="CARD">Tarjeta</option>
                  <option value="CHECK">Cheque</option>
                </select>
                <input
                  required
                  placeholder="Monto"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                />
                <input
                  placeholder="Referencia / Comprobante"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !payAccId}
                className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Registrar movimiento
              </button>
            </form>
          </div>

          <div className="overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-2 py-1.5">Número</th>
                  <th className="px-2 py-1.5">Dirección</th>
                  <th className="px-2 py-1.5">Método</th>
                  <th className="px-2 py-1.5">Fecha</th>
                  <th className="px-2 py-1.5 text-right">Monto</th>
                  <th className="px-2 py-1.5">Referencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-2 py-3 text-center text-slate-400">
                      Sin cobros o pagos registrados.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-2 py-1.5 font-mono">{p.paymentNumber}</td>
                      <td className="px-2 py-1.5">
                        <Badge tone={p.direction === 'INCOMING' ? 'success' : 'warning'}>
                          {p.direction === 'INCOMING' ? 'Entrada' : 'Salida'}
                        </Badge>
                      </td>
                      <td className="px-2 py-1.5">{p.method}</td>
                      <td className="px-2 py-1.5">{p.paymentDate}</td>
                      <td className="px-2 py-1.5 text-right font-mono">
                        {p.currency} {p.amount}
                      </td>
                      <td className="px-2 py-1.5 text-slate-500">{p.reference ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'dgii' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <label className="space-y-1">
              <div className="font-semibold text-slate-700">Formato</div>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as '606' | '607' | '608' | '609')}
                className="rounded border border-slate-300 bg-white px-2 py-1.5"
              >
                <option value="606">606 — Compras de Bienes y Servicios</option>
                <option value="607">607 — Ventas de Bienes y Servicios</option>
                <option value="608">608 — Comprobantes Anulados</option>
                <option value="609">609 — Pagos al Exterior</option>
              </select>
            </label>
            <label className="space-y-1">
              <div className="font-semibold text-slate-700">Período (YYYYMM)</div>
              <input
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="202612"
                maxLength={6}
                className="w-28 rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
              />
            </label>
            <button
              type="button"
              onClick={() => void handleGenerateReport()}
              disabled={reportLoading || period.length !== 6}
              className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {reportLoading ? 'Generando...' : 'Generar reporte'}
            </button>
            {reportResult && (
              <button
                type="button"
                onClick={downloadReportTxt}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
              >
                Descargar TXT
              </button>
            )}
          </div>

          {reportResult && (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success">Formato {reportType}</Badge>
                <span className="text-slate-600">
                  Registros: <strong>{reportResult.recordCount ?? 0}</strong>
                </span>
                {typeof reportResult.excludedEcfCount === 'number' && reportResult.excludedEcfCount > 0 && (
                  <span className="text-amber-700">
                    e-CF excluidos: <strong>{reportResult.excludedEcfCount}</strong>
                  </span>
                )}
                {reportResult.filename && (
                  <span className="font-mono text-slate-500">{reportResult.filename}</span>
                )}
              </div>
              {reportResult.totals && Object.keys(reportResult.totals).length > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {Object.entries(reportResult.totals).map(([key, value]) => (
                    <div key={key} className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-500">
                        {{
                          servicesTotal: 'Servicios',
                          goodsTotal: 'Bienes',
                          billedTotal: 'Total facturado',
                          invoicedTotal: 'Total facturado',
                          itbisBilledTotal: 'ITBIS facturado',
                          itbisRetainedTotal: 'ITBIS retenido',
                          itbisCarriedToCostTotal: 'ITBIS al costo',
                          itbisToAdvanceTotal: 'ITBIS por adelantar',
                          isrRetainedTotal: 'ISR retenido',
                          grossAmountDop: 'Monto bruto (RD$)',
                          isrRetainedDop: 'ISR retenido (RD$)',
                        }[key] ?? key}
                      </div>
                      <div className="font-mono font-semibold text-slate-900">RD${String(value)}</div>
                    </div>
                  ))}
                </div>
              )}
              {(reportResult.recordCount ?? 0) === 0 && (
                <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  No se encontraron documentos para el formato {reportType} en el período {period}. Verifica que existan facturas o compras emitidas en ese mes (YYYYMM).
                </p>
              )}
              <pre className="max-h-60 overflow-auto rounded bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
                {reportResult.txtContent ??
                  reportResult.content ??
                  (Array.isArray(reportResult.lines) && reportResult.lines.length > 0
                    ? reportResult.lines.join('\n')
                    : reportResult.headerLine ?? JSON.stringify(reportResult, null, 2))}
              </pre>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
