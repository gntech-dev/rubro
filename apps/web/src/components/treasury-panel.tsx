'use client';

import { usePermission } from './auth-gate';

import { Badge } from '@rubro/ui';
import { useMemo, useState } from 'react';
import { apiPost } from '../lib/api';

export interface TreasuryAccountRow {
  id: string;
  code: string;
  name: string;
  accountType: 'BANK' | 'PETTY_CASH';
  bankName?: string;
  currency: 'DOP' | 'USD';
  currentBalance: string;
}

export interface TreasuryPaymentRow {
  id: string;
  paymentNumber?: string;
  treasuryAccountId?: string;
  direction: 'INCOMING' | 'OUTGOING';
  method: string;
  currency: 'DOP' | 'USD';
  amount: string;
  paymentDate: string;
  reference?: string;
  status: string;
}

const METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: 'Transferencia',
  BANK_TRANSFER_ACH: 'Transferencia ACH',
  BANK_TRANSFER_LBTR: 'Transferencia LBTR',
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  CHECK: 'Cheque',
  AZUL: 'Azul',
  CARDNET: 'CardNET',
};

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const fmtCur = (currency: string, val: string | number) =>
  `${currency === 'DOP' ? 'RD$' : `${currency} `}${fmtMoney.format(Number(val || 0))}`;

export function TreasuryPanel({
  companyId,
  accounts,
  payments,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  accounts: TreasuryAccountRow[];
  payments: TreasuryPaymentRow[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const canWrite = usePermission('payments:write');
  const [activeForm, setActiveForm] = useState<'none' | 'account' | 'payment'>('none');
  const [search, setSearch] = useState('');
  const [dirFilter, setDirFilter] = useState<'ALL' | 'INCOMING' | 'OUTGOING'>('ALL');
  const [submitting, setSubmitting] = useState(false);

  // Nueva cuenta
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'BANK' | 'PETTY_CASH'>('BANK');
  const [accBank, setAccBank] = useState('');
  const [accCurrency, setAccCurrency] = useState<'DOP' | 'USD'>('DOP');
  const [accOpening, setAccOpening] = useState('0.00');

  // Nuevo movimiento
  const [payAccId, setPayAccId] = useState('');
  const [payDir, setPayDir] = useState<'INCOMING' | 'OUTGOING'>('INCOMING');
  const [payMethod, setPayMethod] = useState<'CASH' | 'BANK_TRANSFER_ACH' | 'BANK_TRANSFER_LBTR' | 'CARD' | 'CHECK'>(
    'BANK_TRANSFER_ACH',
  );
  const [payAmount, setPayAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo' }).format(new Date()),
  );
  const [payRef, setPayRef] = useState('');

  const stats = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const p of payments) {
      if (p.currency !== 'DOP') continue;
      if (p.direction === 'INCOMING') incoming += Number(p.amount || 0);
      else outgoing += Number(p.amount || 0);
    }
    return {
      accountsCount: accounts.length,
      paymentsCount: payments.length,
      incoming,
      outgoing,
    };
  }, [accounts, payments]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (dirFilter !== 'ALL' && p.direction !== dirFilter) return false;
      if (!q) return true;
      return [p.paymentNumber ?? '', p.reference ?? '', METHOD_LABELS[p.method] ?? p.method]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [payments, dirFilter, search]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    setSubmitting(true);
    try {
      const created = await apiPost<TreasuryAccountRow>('/v1/payments/accounts', {
        companyId,
        code: accCode.trim().toUpperCase(),
        name: accName.trim(),
        accountType: accType,
        bankName: accType === 'BANK' ? accBank.trim() || undefined : undefined,
        currency: accCurrency,
        openingBalance: accOpening,
      });
      setAccBank('');
      setAccCode('');
      setAccName('');
      setAccOpening('0.00');
      setActiveForm('none');
      onSuccess(`Cuenta "${created.name}" (${created.code}) creada correctamente.`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    setSubmitting(true);
    try {
      const account = accounts.find((a) => a.id === payAccId);
      await apiPost('/v1/payments', {
        companyId,
        treasuryAccountId: payAccId,
        direction: payDir,
        method: payMethod,
        currency: account?.currency ?? 'DOP',
        amount: payAmount,
        paymentDate,
        allocations: [],
        isAdvance: true,
        reference: payRef.trim() || undefined,
      });
      setPayAmount('');
      setPayRef('');
      setActiveForm('none');
      onSuccess('Movimiento de tesorería registrado.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Cuentas activas</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {stats.accountsCount}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Bancos y caja chica</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Entradas (DOP)</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {fmtCur('DOP', stats.incoming)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Cobros registrados</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Salidas (DOP)</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-rose-700">
            {fmtCur('DOP', stats.outgoing)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Pagos registrados</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Movimientos</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-800">
            {stats.paymentsCount}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Histórico registrado</div>
        </div>
      </div>

      {/* Tarjetas de cuentas */}
      {accounts.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xs"
            >
              <div className="min-w-0 pr-2">
                <div className="truncate font-semibold text-slate-900">{a.name}</div>
                <div className="font-mono text-[10px] text-slate-400">
                  {a.code} · {a.accountType === 'BANK' ? a.bankName || 'Banco' : 'Caja chica'}
                </div>
              </div>
              <div className="shrink-0 font-mono text-sm font-bold text-slate-900">
                {fmtCur(a.currency, a.currentBalance)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filtros y acciones */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar número, método o referencia…"
            className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={dirFilter}
            onChange={(e) => setDirFilter(e.target.value as typeof dirFilter)}
            aria-label="Filtrar por dirección"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Entradas y salidas</option>
            <option value="INCOMING">Solo entradas</option>
            <option value="OUTGOING">Solo salidas</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            hidden={!canWrite} onClick={() => setActiveForm((v) => (v === 'account' ? 'none' : 'account'))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {activeForm === 'account' ? 'Cerrar' : '+ Nueva cuenta'}
          </button>
          <button
            type="button"
            hidden={!canWrite} onClick={() => setActiveForm((v) => (v === 'payment' ? 'none' : 'payment'))}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-xs transition ${
              activeForm === 'payment'
                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {activeForm === 'payment' ? 'Cerrar' : '± Registrar movimiento'}
          </button>
        </div>
      </div>

      {/* Formulario Nueva Cuenta */}
      {activeForm === 'account' && (
        <form
          onSubmit={(e) => void handleCreateAccount(e)}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
        >
          <h3 className="border-b border-slate-200 pb-2 text-sm font-bold text-slate-900">
            Nueva cuenta bancaria o caja chica
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="font-medium text-slate-700">Código *</span>
              <input
                required
                placeholder="BPD-01"
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block lg:col-span-2">
              <span className="font-medium text-slate-700">Nombre de cuenta *</span>
              <input
                required
                placeholder="Cuenta Corriente Principal"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Tipo</span>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as 'BANK' | 'PETTY_CASH')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="BANK">Banco</option>
                <option value="PETTY_CASH">Caja chica</option>
              </select>
            </label>
            {accType === 'BANK' && (
              <label className="block">
                <span className="font-medium text-slate-700">Banco</span>
                <input
                  placeholder="Popular, Reservas…"
                  value={accBank}
                  onChange={(e) => setAccBank(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </label>
            )}
            <label className="block">
              <span className="font-medium text-slate-700">Moneda</span>
              <select
                value={accCurrency}
                onChange={(e) => setAccCurrency(e.target.value as 'DOP' | 'USD')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="DOP">DOP (RD$)</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Saldo inicial</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Guardando…' : 'Crear cuenta'}
            </button>
          </div>
        </form>
      )}

      {/* Formulario Registrar Movimiento */}
      {activeForm === 'payment' && (
        <form
          onSubmit={(e) => void handleRecordPayment(e)}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs"
        >
          <h3 className="border-b border-emerald-200/70 pb-2 text-sm font-bold text-slate-900">
            Registrar cobro o pago como anticipo sin aplicar a factura
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block lg:col-span-2">
              <span className="font-medium text-slate-700">Cuenta *</span>
              <select
                required
                value={payAccId}
                onChange={(e) => setPayAccId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="">Selecciona cuenta…</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name} ({fmtCur(a.currency, a.currentBalance)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Dirección</span>
              <select
                value={payDir}
                onChange={(e) => setPayDir(e.target.value as 'INCOMING' | 'OUTGOING')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="INCOMING">Cobro (Entrada)</option>
                <option value="OUTGOING">Pago (Salida)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Método</span>
              <select
                value={payMethod}
                onChange={(e) =>
                  setPayMethod(e.target.value as 'CASH' | 'BANK_TRANSFER_ACH' | 'BANK_TRANSFER_LBTR' | 'CARD' | 'CHECK')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="BANK_TRANSFER_ACH">Transferencia ACH</option>
                <option value="BANK_TRANSFER_LBTR">Transferencia LBTR</option>
                <option value="CASH">Efectivo</option>
                <option value="CARD">Tarjeta</option>
                <option value="CHECK">Cheque</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Fecha del movimiento *</span>
              <input required type="date" value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5" />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Monto *</span>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block lg:col-span-2">
              <span className="font-medium text-slate-700">Referencia / Comprobante</span>
              <input
                placeholder="No. transferencia, cheque o recibo"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={submitting || !payAccId}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 sm:w-auto"
              >
                {submitting ? 'Registrando…' : 'Registrar movimiento'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabla */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Número</th>
              <th className="px-3 py-2.5 font-semibold">Dirección</th>
              <th className="px-3 py-2.5 font-semibold">Método</th>
              <th className="px-3 py-2.5 font-semibold">Fecha</th>
              <th className="px-3 py-2.5 text-right font-semibold">Monto</th>
              <th className="px-3 py-2.5 font-semibold">Referencia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPayments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                  {payments.length === 0
                    ? 'Sin cobros o pagos registrados.'
                    : 'No hay movimientos que coincidan con el filtro.'}
                </td>
              </tr>
            ) : (
              filteredPayments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                    {p.paymentNumber ?? p.id.slice(0, 8)}
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge tone={p.direction === 'INCOMING' ? 'success' : 'warning'}>
                      {p.direction === 'INCOMING' ? 'Entrada' : 'Salida'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">{METHOD_LABELS[p.method] ?? p.method}</td>
                  <td className="px-3 py-2.5 text-slate-600">{p.paymentDate.slice(0, 10)}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                    {fmtCur(p.currency, p.amount)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{p.reference ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
