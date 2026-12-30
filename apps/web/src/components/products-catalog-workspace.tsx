'use client';

import { usePermission } from './auth-gate';

import { Badge, Card } from '@rubro/ui';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiPatch, apiPost } from '../lib/api';
import { useAuthSession } from './auth-gate';

interface ItemRecord {
  id: string;
  sku: string;
  barcode?: string;
  name: string;
  category?: string;
  imageUrl?: string;
  itemType: 'PRODUCT' | 'SERVICE';
  unitOfMeasure: string;
  unitPrice: string;
  taxCategory: 'STANDARD' | 'REDUCED' | 'ZERO' | 'EXEMPT';
  isActive: boolean;
}

interface StockBalanceRecord {
  itemId: string;
  warehouseId: string;
  quantityOnHand: string;
}

const TAX_LABELS: Record<ItemRecord['taxCategory'], string> = {
  STANDARD: 'ITBIS 18%',
  REDUCED: 'ITBIS 16%',
  ZERO: 'ITBIS 0%',
  EXEMPT: 'Exento',
};

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rd = (value: string | number) => `RD$${fmtMoney.format(Number(value || 0))}`;

export function ProductsCatalogWorkspace() {
  const canSell = usePermission('pos:operate');
  const canWrite = usePermission('inventory:write');
  const { companyId } = useAuthSession();
  const resolvedCompanyId = companyId || 'default-company';

  const [items, setItems] = useState<ItemRecord[]>([]);
  const [balances, setBalances] = useState<StockBalanceRecord[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PRODUCT' | 'SERVICE'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('Todas');

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [itemSku, setItemSku] = useState('');
  const [itemBarcode, setItemBarcode] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [itemType, setItemType] = useState<'PRODUCT' | 'SERVICE'>('PRODUCT');
  const [itemPrice, setItemPrice] = useState('1000.00');
  const [itemTax, setItemTax] = useState<ItemRecord['taxCategory']>('STANDARD');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = `companyId=${encodeURIComponent(resolvedCompanyId)}`;
      const [itemData, balanceData] = await Promise.all([
        apiGet<ItemRecord[]>(`/v1/items?${q}`),
        apiGet<StockBalanceRecord[]>(`/v1/inventory/balances?${q}`).catch(() => null),
      ]);
      setItems(itemData);
      setBalances(balanceData);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar el catálogo de productos.');
    } finally {
      setLoading(false);
    }
  }, [resolvedCompanyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stockByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of balances ?? []) {
      map.set(row.itemId, (map.get(row.itemId) ?? 0) + Number(row.quantityOnHand || 0));
    }
    return map;
  }, [balances]);

  const stats = useMemo(() => {
    let products = 0;
    let services = 0;
    let outOfStock = 0;
    let withBarcode = 0;
    for (const it of items) {
      if (it.itemType === 'PRODUCT') {
        products += 1;
        if ((stockByItem.get(it.id) ?? 0) <= 0) outOfStock += 1;
      } else {
        services += 1;
      }
      if (it.barcode && it.barcode.trim().length > 0) withBarcode += 1;
    }
    return {
      total: items.length,
      products,
      services,
      outOfStock,
      withBarcode,
    };
  }, [items, stockByItem]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(items.map((it) => it.category?.trim()).filter((c): c is string => Boolean(c))),
    ).sort((a, b) => a.localeCompare(b, 'es-DO'));
    return ['Todas', ...unique];
  }, [items]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((it) => {
      if (typeFilter !== 'ALL' && it.itemType !== typeFilter) return false;
      const matchesCategory = categoryFilter === 'Todas' || (it.category ?? '').trim() === categoryFilter;
      if (!matchesCategory) return false;
      if (!term) return true;
      return [it.name, it.sku, it.barcode ?? '', it.category ?? '']
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [items, query, typeFilter, categoryFilter]);

  const resetForm = () => {
    setEditingItemId(null);
    setItemSku('');
    setItemBarcode('');
    setItemName('');
    setItemCategory('');
    setItemImageUrl('');
    setItemType('PRODUCT');
    setItemPrice('1000.00');
    setItemTax('STANDARD');
  };

  const startEdit = (it: ItemRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingItemId(it.id);
    setItemSku(it.sku);
    setItemBarcode(it.barcode ?? '');
    setItemName(it.name);
    setItemCategory(it.category ?? '');
    setItemImageUrl(it.imageUrl ?? '');
    setItemType(it.itemType);
    setItemPrice(it.unitPrice);
    setItemTax(it.taxCategory);
    setShowForm(true);
  };

  const toggleCreateForm = () => {
    if (showForm && !editingItemId) {
      setShowForm(false);
    } else {
      resetForm();
      setShowForm(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const barcode = itemBarcode.trim();
      const category = itemCategory.trim();
      const imageUrl = itemImageUrl.trim();
      if (editingItemId) {
        const updated = await apiPatch<ItemRecord>(`/v1/items/${editingItemId}`, {
          name: itemName,
          barcode: barcode || null,
          category: category || null,
          imageUrl: imageUrl || null,
          unitPrice: itemPrice,
          taxCategory: itemTax,
        });
        setBrokenImages((prev) => ({ ...prev, [updated.id]: false }));
        resetForm();
        setShowForm(false);
        setSuccessMsg(`Artículo "${updated.name}" (${updated.sku}) actualizado.`);
      } else {
        const created = await apiPost<ItemRecord>('/v1/items', {
          companyId: resolvedCompanyId,
          sku: itemSku,
          barcode: barcode || undefined,
          name: itemName,
          category: category || undefined,
          imageUrl: imageUrl || undefined,
          itemType,
          unitPrice: itemPrice,
          taxCategory: itemTax,
        });
        resetForm();
        setShowForm(false);
        setSuccessMsg(`Artículo "${created.name}" (${created.sku}) creado.`);
      }
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : editingItemId
            ? 'No se pudo actualizar el artículo.'
            : 'No se pudo crear el artículo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title={`Productos y servicios (${items.length})`}
      subtitle="Catálogo comercial usado en Punto de venta y Facturación, con soporte para código de barras."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <Link href="/operaciones?tab=inventory" className="font-medium text-emerald-700 hover:underline">
            {canWrite ? 'Ajustar existencias' : 'Consultar existencias'} →
          </Link>
          <Link hidden={!canSell} href="/pos" className="font-medium text-emerald-700 hover:underline">
            Ir al POS →
          </Link>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? 'Cargando…' : 'Actualizar'}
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Total catálogo</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{stats.total}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              {stats.products} prod. · {stats.services} serv.
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Productos físicos</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
              {stats.products}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">Con control de stock</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Sin stock</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-amber-700">
              {balances ? stats.outOfStock : 'Sin datos'}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">Requieren reposición</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-medium text-slate-500">Con código de barras</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-sky-700">
              {stats.withBarcode}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">Listos para escáner POS</div>
          </div>
        </div>

        {/* Barra de búsqueda, filtros y acción */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar nombre, SKU, código de barras…"
                aria-label="Buscar productos"
                className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
              />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'PRODUCT' | 'SERVICE')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                aria-label="Filtrar por tipo"
              >
                <option value="ALL">Todos los tipos</option>
                <option value="PRODUCT">Solo productos</option>
                <option value="SERVICE">Solo servicios</option>
              </select>
            </div>

            <button
              type="button"
              hidden={!canWrite} onClick={toggleCreateForm}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-xs transition ${
                showForm && !editingItemId
                  ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {showForm && !editingItemId ? 'Cerrar formulario' : '+ Nuevo artículo'}
            </button>
          </div>

          {categories.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    categoryFilter === cat
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Formulario desplegable */}
        {showForm && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
          >
            <div className="flex items-center justify-between border-b border-emerald-200/70 pb-2">
              <h3 className="text-sm font-bold text-slate-900">
                {editingItemId ? `Editando ${itemSku}` : 'Nuevo producto o servicio'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Cerrar
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">SKU *</span>
                <input
                  required
                  disabled={Boolean(editingItemId)}
                  value={itemSku}
                  onChange={(e) => setItemSku(e.target.value)}
                  placeholder="PROD-001"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>

              <label className="block lg:col-span-2">
                <span className="text-xs font-medium text-slate-700">Nombre *</span>
                <input
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Café Santo Domingo 1 lb"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Tipo</span>
                <select
                  disabled={Boolean(editingItemId)}
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value as 'PRODUCT' | 'SERVICE')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                >
                  <option value="PRODUCT">Producto</option>
                  <option value="SERVICE">Servicio</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Precio (DOP) *</span>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="1000.00"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">ITBIS</span>
                <select
                  value={itemTax}
                  onChange={(e) => setItemTax(e.target.value as ItemRecord['taxCategory'])}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="STANDARD">ITBIS 18%</option>
                  <option value="REDUCED">ITBIS 16%</option>
                  <option value="ZERO">ITBIS 0%</option>
                  <option value="EXEMPT">Exento</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Categoría comercial</span>
                <input
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value)}
                  placeholder="Bebidas, Ferretería…"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Código de barras</span>
                <input
                  value={itemBarcode}
                  onChange={(e) => setItemBarcode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder="EAN-13 / UPC"
                  maxLength={64}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </label>

              <label className="block sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-medium text-slate-700">
                  Foto (URL https:// o /ruta)
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    value={itemImageUrl}
                    onChange={(e) => setItemImageUrl(e.target.value)}
                    placeholder="https://cdn.miempresa.com.do/producto.jpg"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                  {itemImageUrl.trim() && (
                    <img
                      src={itemImageUrl.trim()}
                      alt="Vista previa"
                      className="h-8 w-8 shrink-0 rounded border border-slate-200 bg-white object-cover"
                    />
                  )}
                </div>
              </label>

              <div className="flex items-end justify-end gap-2">
                {editingItemId && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowForm(false);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting
                    ? 'Guardando…'
                    : editingItemId
                      ? 'Guardar cambios'
                      : 'Crear artículo'}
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
                <th className="px-3 py-2.5 font-semibold">Artículo</th>
                <th className="px-3 py-2.5 font-semibold">Categoría</th>
                <th className="px-3 py-2.5 font-semibold">Tipo</th>
                <th className="px-3 py-2.5 font-semibold">Existencias</th>
                <th className="px-3 py-2.5 font-semibold">ITBIS</th>
                <th className="px-3 py-2.5 text-right font-semibold">Precio</th>
                <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    Cargando productos…
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                    {items.length === 0
                      ? 'No hay productos ni servicios registrados aún. Usa "+ Nuevo artículo" para crear el primero.'
                      : 'No hay artículos que coincidan con el filtro actual.'}
                  </td>
                </tr>
              ) : (
                filteredItems.map((it) => {
                  const showImage = Boolean(it.imageUrl && !brokenImages[it.id]);
                  const initials = it.name.trim().slice(0, 2).toUpperCase();
                  const qty = stockByItem.get(it.id) ?? 0;
                  return (
                    <tr key={it.id} className="text-slate-700 transition-colors hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {showImage ? (
                            <img
                              src={it.imageUrl}
                              alt={it.name}
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [it.id]: true }))
                              }
                              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-gradient-to-br from-slate-50 to-slate-100 text-[10px] font-bold text-slate-500"
                            >
                              {initials}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900">{it.name}</div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {it.sku}
                              {it.barcode ? ` · CB: ${it.barcode}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {it.category ? (
                          <Badge tone="info">{it.category}</Badge>
                        ) : (
                          <span className="text-slate-400">Sin categoría</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {it.itemType === 'PRODUCT' ? 'Producto' : 'Servicio'}
                      </td>
                      <td className="px-3 py-2.5">
                        {it.itemType === 'SERVICE' ? (
                          <Badge tone="neutral">No aplica</Badge>
                        ) : !balances ? <Badge tone="neutral">Stock sin confirmar</Badge> : qty > 0 ? (
                          <Badge tone="success">{qty} disp.</Badge>
                        ) : (
                          <Badge tone="warning">Sin stock</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone="neutral">{TAX_LABELS[it.taxCategory]}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                        {rd(it.unitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          hidden={!canWrite} onClick={() => startEdit(it)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
