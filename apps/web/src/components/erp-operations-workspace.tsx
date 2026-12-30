'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { useAuthSession } from './auth-gate';
import {
  type DgiiReportFormat,
  type DgiiReportResponse,
  DgiiReportsPanel,
} from './dgii-reports-panel';
import { InventoryPanel } from './inventory-panel';
import { QueryTabSync } from './query-tab-sync';
import { TreasuryPanel } from './treasury-panel';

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
        <InventoryPanel
          companyId={resolvedCompanyId}
          warehouses={warehouses}
          items={items}
          balances={balances}
          kardex={kardex}
          onReload={loadAll}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      )}

      {tab === 'payments' && (
        <TreasuryPanel
          companyId={resolvedCompanyId}
          accounts={accounts}
          payments={payments}
          onReload={loadAll}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      )}

      {tab === 'dgii' && (
        <DgiiReportsPanel
          reportType={reportType}
          period={period}
          reportResult={reportResult}
          reportLoading={reportLoading}
          onSelectType={(next: DgiiReportFormat) => setReportType(next)}
          onChangePeriod={setPeriod}
          onGenerate={() => void handleGenerateReport()}
          onDownload={downloadReportTxt}
        />
      )}
    </Card>
  );
}
