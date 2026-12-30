'use client';

import { Badge, Card } from '@rubro/ui';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiPatch, apiPost } from '../lib/api';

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

export function ProductsCatalogWorkspace() {
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [balances, setBalances] = useState<StockBalanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [query, setQuery] = useState('');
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
      const [itemData, balanceData] = await Promise.all([
        apiGet<ItemRecord[]>('/v1/items?companyId=default-company'),
        apiGet<StockBalanceRecord[]>('/v1/inventory/balances?companyId=default-company').catch(() => []),
      ]);
      setItems(itemData);
      setBalances(balanceData);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar el catálogo de productos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stockByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of balances) {
      map.set(row.itemId, (map.get(row.itemId) ?? 0) + Number(row.quantityOnHand || 0));
    }
    return map;
  }, [balances]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(items.map((it) => it.category?.trim()).filter((c): c is string => Boolean(c))),
    ).sort((a, b) => a.localeCompare(b, 'es-DO'));
    return ['Todas', ...unique];
  }, [items]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((it) => {
      const matchesCategory = categoryFilter === 'Todas' || (it.category ?? '').trim() === categoryFilter;
      if (!matchesCategory) return false;
      if (!term) return true;
      return [it.name, it.sku, it.barcode ?? '', it.category ?? ''].join(' ').toLowerCase().includes(term);
    });
  }, [items, query, categoryFilter]);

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
        setSuccessMsg(`Artículo "${updated.name}" (${updated.sku}) actualizado.`);
      } else {
        const created = await apiPost<ItemRecord>('/v1/items', {
          companyId: 'default-company',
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
      title="Productos y Servicios"
      subtitle="Crea y edita el catálogo comercial usado en el Punto de venta y en Facturación."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <Badge tone="neutral">{items.length} artículos</Badge>
          <span className="text-slate-400">·</span>
          <Link href="/operaciones?tab=inventory" className="font-medium text-emerald-700 hover:underline">
            Ajustar existencias en Inventario
          </Link>
          <span className="text-slate-400">·</span>
          <Link href="/pos" className="font-medium text-emerald-700 hover:underline">
            Ir al Punto de venta
          </Link>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Actualizar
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

      <div className="space-y-4">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700">SKU *</label>
            <input
              required
              disabled={Boolean(editingItemId)}
              value={itemSku}
              onChange={(e) => setItemSku(e.target.value)}
              placeholder="PROD-001"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Nombre *</label>
            <input
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Café Santo Domingo 1 lb"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Tipo</label>
            <select
              disabled={Boolean(editingItemId)}
              value={itemType}
              onChange={(e) => setItemType(e.target.value as 'PRODUCT' | 'SERVICE')}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
            >
              <option value="PRODUCT">Producto</option>
              <option value="SERVICE">Servicio</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Precio (DOP) *</label>
            <input
              required
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              placeholder="1000.00"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">ITBIS</label>
            <select
              value={itemTax}
              onChange={(e) => setItemTax(e.target.value as ItemRecord['taxCategory'])}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="STANDARD">ITBIS 18%</option>
              <option value="REDUCED">ITBIS 16%</option>
              <option value="ZERO">ITBIS 0%</option>
              <option value="EXEMPT">Exento</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Categoría comercial</label>
            <input
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value)}
              placeholder="Bebidas, Ferretería..."
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Código de barras</label>
            <input
              value={itemBarcode}
              onChange={(e) => setItemBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              placeholder="EAN-13 / UPC"
              maxLength={64}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Foto (URL https:// o /ruta)
            </label>
            <input
              value={itemImageUrl}
              onChange={(e) => setItemImageUrl(e.target.value)}
              placeholder="https://cdn.miempresa.com.do/producto.jpg"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="flex items-end justify-end gap-2">
            {editingItemId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting
                ? 'Guardando...'
                : editingItemId
                  ? 'Guardar cambios'
                  : 'Crear producto'}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, SKU, código de barras o categoría..."
            aria-label="Buscar productos"
            className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Artículo</th>
                <th className="py-2 pr-3 font-medium">Categoría</th>
                <th className="py-2 pr-3 font-medium">Tipo</th>
                <th className="py-2 pr-3 font-medium">Existencias</th>
                <th className="py-2 pr-3 font-medium">ITBIS</th>
                <th className="py-2 pr-3 font-medium text-right">Precio (DOP)</th>
                <th className="py-2 font-medium text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    Cargando productos...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    {items.length === 0
                      ? 'No hay productos ni servicios registrados aún. Usa el formulario de arriba para crear el primero.'
                      : 'No hay artículos que coincidan con el filtro.'}
                  </td>
                </tr>
              ) : (
                filteredItems.map((it) => {
                  const showImage = Boolean(it.imageUrl && !brokenImages[it.id]);
                  const initials = it.name.trim().slice(0, 2).toUpperCase();
                  const qty = stockByItem.get(it.id) ?? 0;
                  return (
                    <tr key={it.id} className="text-slate-700">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2.5">
                          {showImage ? (
                            <img
                              src={it.imageUrl}
                              alt={it.name}
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [it.id]: true }))
                              }
                              className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-[10px] font-bold text-slate-500"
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
                      <td className="py-2 pr-3">
                        {it.category ? (
                          <Badge tone="info">{it.category}</Badge>
                        ) : (
                          <span className="text-slate-400">Sin categoría</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {it.itemType === 'PRODUCT' ? 'Producto' : 'Servicio'}
                      </td>
                      <td className="py-2 pr-3">
                        {it.itemType === 'SERVICE' ? (
                          <Badge tone="neutral">No aplica</Badge>
                        ) : qty > 0 ? (
                          <Badge tone="success">{qty} disp.</Badge>
                        ) : (
                          <Badge tone="warning">Sin stock</Badge>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge tone="neutral">{TAX_LABELS[it.taxCategory]}</Badge>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">RD${it.unitPrice}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => startEdit(it)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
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
