'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiGet } from '../lib/api';
import { useAuthSession } from './auth-gate';
import {
  type DgiiReportFormat,
  type DgiiReportResponse,
  DgiiReportsPanel,
  validReportPeriod,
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

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Reportes DGII
  const [period, setPeriod] = useState(defaultPeriod);
  const [reportType, setReportType] = useState<'606' | '607' | '608' | '609'>('607');
  const [reportResult, setReportResult] = useState<DgiiReportResponse | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const generation = useRef(0);
  const loadAll = useCallback(async () => {
    const request = ++generation.current;
    const company = encodeURIComponent(companyId || 'default-company');
    setLoading(true);
    try {
      if (tab === 'inventory') {
        const [whData, itemData, balData, kardexData] = await Promise.all([
          apiGet<WarehouseRecord[]>(`/v1/inventory/warehouses?companyId=${company}`),
          apiGet<ItemOption[]>(`/v1/items?companyId=${company}`),
          apiGet<StockBalanceRecord[]>(`/v1/inventory/balances?companyId=${company}`),
          apiGet<InventoryLedgerRecord[]>(`/v1/inventory/kardex`),
        ]);
        if (request !== generation.current) return;
        setWarehouses(whData);
        setItems(itemData);
        setBalances(balData);
        setKardex(kardexData);
      }
      if (tab === 'payments') {
        const [accData, payData] = await Promise.all([
          apiGet<TreasuryAccountRecord[]>(`/v1/payments/accounts?companyId=${company}`),
          apiGet<PaymentRecord[]>(`/v1/payments?companyId=${company}`),
        ]);
        if (request !== generation.current) return;
        setAccounts(accData);
        setPayments(payData);
      }
      setErrorMsg(null);
    } catch (err) {
      if (request !== generation.current) return;
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar operación ERP.');
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [tab, companyId]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested && VALID_OPERATIONS_TABS.some(value => value === requested) && requested !== tab) return;
    setSuccessMsg(null);
    void loadAll();
    return () => { generation.current += 1; };
  }, [loadAll, tab]);

  const reportRequest = useRef(0);
  const handleGenerateReport = useCallback(async (type = reportType, targetPeriod = period) => {
    const request = ++reportRequest.current;
    setReportResult(null);
    if (!validReportPeriod(targetPeriod)) {
      setReportLoading(false);
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setReportLoading(true);
    try {
      const extra = type === '607' ? '&includeEcf=true' : '';
      const data = await apiGet<DgiiReportResponse>(
        `/v1/fiscal/reports/${type}?companyId=${encodeURIComponent(resolvedCompanyId)}&period=${encodeURIComponent(targetPeriod)}${extra}`,
      );
      if (request === reportRequest.current) setReportResult(data);
    } catch (err) {
      if (request !== reportRequest.current) return;
      setReportResult(null);
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar el reporte DGII.');
    } finally {
      if (request === reportRequest.current) setReportLoading(false);
    }
  }, [reportType, period, resolvedCompanyId]);

  useEffect(() => {
    if (tab === 'dgii') {
      void handleGenerateReport(reportType, period);
    }
    return () => { reportRequest.current += 1; };
  }, [tab, reportType, period, handleGenerateReport]);

  const downloadReportTxt = (text: string) => {
    if (!reportResult) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = reportResult.filename ?? `DGII_${reportType}_${period}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
