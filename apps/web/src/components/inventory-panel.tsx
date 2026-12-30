'use client';

import { usePermission } from './auth-gate';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { apiPost } from '../lib/api';

export interface InventoryWarehouseOption {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface InventoryItemOption {
  id: string;
  sku: string;
  name: string;
  itemType?: string;
}

export interface InventoryBalanceRow {
  warehouseId: string;
  itemId: string;
  quantityOnHand: string;
  averageUnitCost: string;
  belowMinimum?: boolean;
}

export interface InventoryKardexRow {
  id: string;
  warehouseId: string;
  itemId: string;
  movementType: string;
  quantityDelta: string;
  unitCostApplied: string;
  balanceQuantityAfter: string;
  createdAt: string;
}

const MOVEMENT_META: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }
> = {
  PURCHASE_RECEIPT: { label: 'Compra', tone: 'success' },
  SALE_DISPATCH: { label: 'Venta', tone: 'info' },
  RETURN_IN: { label: 'Devolución', tone: 'warning' },
  RETURN_OUT: { label: 'Dev. proveedor', tone: 'warning' },
  TRANSFER_IN: { label: 'Entrada transf.', tone: 'info' },
  TRANSFER_OUT: { label: 'Salida transf.', tone: 'info' },
  ADJUSTMENT_IN: { label: 'Ajuste (+)', tone: 'success' },
  ADJUSTMENT_OUT: { label: 'Ajuste (−)', tone: 'danger' },
};

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const fmtQty = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 4,
});
const rd = (value: number | string) => `RD$${fmtMoney.format(Number(value || 0))}`;

export function InventoryPanel({
  companyId,
  warehouses,
  items,
  balances,
  kardex,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  warehouses: InventoryWarehouseOption[];
  items: InventoryItemOption[];
  balances: InventoryBalanceRow[];
  kardex: InventoryKardexRow[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const canWrite = usePermission('inventory:write');
  const [activeForm, setActiveForm] = useState<'none' | 'warehouse' | 'adjust'>('none');
  const [search, setSearch] = useState('');
  const [whFilter, setWhFilter] = useState('ALL');
  const [submitting, setSubmitting] = useState(false);

  // Nuevo almacén
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');

  // Ajuste de inventario
  const [adjWhId, setAdjWhId] = useState('');
  const [adjItemId, setAdjItemId] = useState('');
  const [adjType, setAdjType] = useState<'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT'>('ADJUSTMENT_IN');
  const [adjQty, setAdjQty] = useState('');
  const [adjCost, setAdjCost] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const warehouseName = (id: string) =>
    warehouses.find((w) => w.id === id)?.name ?? id.slice(0, 8);
  const itemName = (id: string) => items.find((i) => i.id === id)?.name ?? id.slice(0, 8);
  const itemSku = (id: string) => items.find((i) => i.id === id)?.sku ?? '';

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalValue = 0;
    let lowStockCount = 0;
    for (const b of balances) {
      const qty = Number(b.quantityOnHand || 0);
      const cost = Number(b.averageUnitCost || 0);
      totalUnits += qty;
      totalValue += qty * cost;
      if (b.belowMinimum) lowStockCount += 1;
    }
    return {
      warehouseCount: warehouses.filter((w) => w.isActive !== false).length,
      totalUnits,
      totalValue,
      lowStockCount,
    };
  }, [warehouses, balances]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return balances.filter((b) => {
      if (whFilter !== 'ALL' && b.warehouseId !== whFilter) return false;
      if (!q) return true;
      return [warehouseName(b.warehouseId), itemName(b.itemId), itemSku(b.itemId)]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [balances, whFilter, search, warehouses, items]);

  const filteredKardex = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kardex
      .filter((k) => {
        if (whFilter !== 'ALL' && k.warehouseId !== whFilter) return false;
        if (!q) return true;
        return [itemName(k.itemId), itemSku(k.itemId), k.movementType]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 15);
  }, [kardex, whFilter, search, items]);

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    setSubmitting(true);
    try {
      const created = await apiPost<InventoryWarehouseOption>('/v1/inventory/warehouses', {
        companyId,
        code: whCode.trim().toUpperCase(),
        name: whName.trim(),
      });
      setWhCode('');
      setWhName('');
      setActiveForm('none');
      onSuccess(`Almacén "${created.name}" (${created.code}) creado correctamente.`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo crear el almacén.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    setSubmitting(true);
    try {
      await apiPost('/v1/inventory/adjustments', {
        companyId,
        warehouseId: adjWhId,
        itemId: adjItemId,
        movementType: adjType,
        quantity: adjQty,
        unitCost: adjType === 'ADJUSTMENT_IN' ? adjCost : undefined,
        reason: adjReason.trim(),
      });
      setActiveForm('none');
      setAdjQty('');
      setAdjCost('');
      setAdjReason('');
      onSuccess('Movimiento registrado en el Kárdex.');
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
          <div className="text-[11px] font-medium text-slate-500">Almacenes activos</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {stats.warehouseCount}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Ubicaciones habilitadas</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Unidades en stock</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {fmtQty.format(stats.totalUnits)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            {balances.length} registro{balances.length === 1 ? '' : 's'} de saldo
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Valor estimado</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {rd(stats.totalValue)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Costo promedio ponderado</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Stock bajo</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-amber-700">
            {stats.lowStockCount}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Debajo del mínimo</div>
        </div>
      </div>

      {/* Barra de filtros y acciones */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar artículo, SKU o almacén…"
            className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={whFilter}
            onChange={(e) => setWhFilter(e.target.value)}
            aria-label="Filtrar por almacén"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Todos los almacenes</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            hidden={!canWrite} onClick={() => setActiveForm((v) => (v === 'warehouse' ? 'none' : 'warehouse'))}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeForm === 'warehouse'
                ? 'border border-slate-300 bg-white text-slate-800'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {activeForm === 'warehouse' ? 'Cerrar' : '+ Nuevo almacén'}
          </button>
          <button
            type="button"
            hidden={!canWrite} onClick={() => setActiveForm((v) => (v === 'adjust' ? 'none' : 'adjust'))}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-xs transition ${
              activeForm === 'adjust'
                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {activeForm === 'adjust' ? 'Cerrar' : '± Ajuste de inventario'}
          </button>
        </div>
      </div>

      {/* Formulario Nuevo Almacén */}
      {activeForm === 'warehouse' && (
        <form
          onSubmit={(e) => void handleCreateWarehouse(e)}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h3 className="text-sm font-bold text-slate-900">Crear nuevo almacén</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="font-medium text-slate-700">Código *</span>
              <input
                required
                placeholder="ALM-01"
                value={whCode}
                onChange={(e) => setWhCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="font-medium text-slate-700">Nombre del almacén *</span>
              <input
                required
                placeholder="Almacén Principal Santo Domingo"
                value={whName}
                onChange={(e) => setWhName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Guardando…' : 'Guardar almacén'}
            </button>
          </div>
        </form>
      )}

      {/* Formulario Ajuste de Inventario */}
      {activeForm === 'adjust' && (
        <form
          onSubmit={(e) => void handleAdjustStock(e)}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-emerald-200/70 pb-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Ajuste de inventario (Kárdex)</h3>
              <p className="text-[11px] text-slate-600">
                Registra entradas iniciales, conteos físicos o mermas. Para crear artículos visita{' '}
                <Link href="/productos" className="font-semibold text-emerald-700 underline">
                  Productos y servicios
                </Link>
                .
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="font-medium text-slate-700">Almacén *</span>
              <select
                required
                value={adjWhId}
                onChange={(e) => setAdjWhId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="">Selecciona…</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-medium text-slate-700">Artículo *</span>
              <select
                required
                value={adjItemId}
                onChange={(e) => setAdjItemId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="">Selecciona…</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.sku} — {i.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-medium text-slate-700">Tipo de movimiento</span>
              <select
                value={adjType}
                onChange={(e) =>
                  setAdjType(e.target.value as 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="ADJUSTMENT_IN">Entrada (+)</option>
                <option value="ADJUSTMENT_OUT">Salida (−)</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="font-medium text-slate-700">Cantidad *</span>
                <input
                  required
                  type="number"
                  min="0.0001"
                  step="any"
                  value={adjQty}
                  onChange={(e) => setAdjQty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </label>
              {adjType === 'ADJUSTMENT_IN' && (
                <label className="block">
                  <span className="font-medium text-slate-700">Costo *</span>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={adjCost}
                    onChange={(e) => setAdjCost(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                  />
                </label>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="block flex-1">
              <span className="font-medium text-slate-700">Motivo del ajuste *</span>
              <input
                required
                placeholder="Ej. Inventario inicial / conteo físico"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <button
              type="submit"
              disabled={submitting || !adjWhId || !adjItemId}
              className="rounded-lg bg-emerald-600 px-5 py-2 font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Registrando…' : 'Registrar movimiento'}
            </button>
          </div>
        </form>
      )}

      {/* Tablas de existencias y Kárdex */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            Existencias actuales ({filteredBalances.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Artículo</th>
                  <th className="px-3 py-2 font-semibold">Almacén</th>
                  <th className="px-3 py-2 text-right font-semibold">Stock</th>
                  <th className="px-3 py-2 text-right font-semibold">Costo prom.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBalances.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                      Sin existencias que coincidan con el filtro.
                    </td>
                  </tr>
                ) : (
                  filteredBalances.map((b) => (
                    <tr key={`${b.warehouseId}-${b.itemId}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{itemName(b.itemId)}</div>
                        {itemSku(b.itemId) && (
                          <div className="font-mono text-[10px] text-slate-400">
                            {itemSku(b.itemId)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{warehouseName(b.warehouseId)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                        {fmtQty.format(Number(b.quantityOnHand || 0))}{' '}
                        {b.belowMinimum && <Badge tone="warning">Bajo</Badge>}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        {rd(b.averageUnitCost)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            Últimos movimientos Kárdex ({filteredKardex.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Movimiento</th>
                  <th className="px-3 py-2 font-semibold">Artículo</th>
                  <th className="px-3 py-2 text-right font-semibold">Delta</th>
                  <th className="px-3 py-2 text-right font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredKardex.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                      Sin movimientos registrados en Kárdex.
                    </td>
                  </tr>
                ) : (
                  filteredKardex.map((entry) => {
                    const meta = MOVEMENT_META[entry.movementType] ?? {
                      label: entry.movementType,
                      tone: 'neutral' as const,
                    };
                    const delta = Number(entry.quantityDelta || 0);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td className="px-3 py-2 text-slate-800">{itemName(entry.itemId)}</td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold ${
                            delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-rose-700' : 'text-slate-600'
                          }`}
                        >
                          {delta > 0 ? `+${fmtQty.format(delta)}` : fmtQty.format(delta)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700">
                          {fmtQty.format(Number(entry.balanceQuantityAfter || 0))}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
