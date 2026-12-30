'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPatch, apiPost, apiUrl } from '../lib/api';
import { QueryTabSync } from './query-tab-sync';

type WorkspaceTab = 'customers' | 'items' | 'invoices';
const VALID_SALES_TABS: readonly WorkspaceTab[] = ['customers', 'invoices'];

interface CustomerRecord {
  id: string;
  legalName: string;
  taxId?: string;
  taxIdKind?: 'RNC' | 'CEDULA';
  fiscalClassification: string;
  defaultEcfType: string;
  email?: string;
  phone?: string;
  isActive: boolean;
}

interface ItemRecord {
  id: string;
  sku: string;
  name: string;
  category?: string;
  imageUrl?: string;
  itemType: 'PRODUCT' | 'SERVICE';
  unitOfMeasure: string;
  unitPrice: string;
  taxCategory: 'STANDARD' | 'REDUCED' | 'ZERO' | 'EXEMPT';
  isActive: boolean;
}

interface InvoiceRecord {
  id: string;
  documentType: string;
  eNcf: string;
  isElectronic: boolean;
  status: string;
  buyerLegalName?: string;
  buyerTaxId?: string;
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
  currency: string;
  issueDate: string;
  sequenceExpiresAt?: string;
}

const TAX_LABELS: Record<ItemRecord['taxCategory'], string> = {
  STANDARD: 'ITBIS 18%',
  REDUCED: 'ITBIS 16%',
  ZERO: 'ITBIS 0%',
  EXEMPT: 'Exento',
};

const INVOICE_TYPES = [
  { code: 'B01', label: 'B01 — Crédito Fiscal (Gracia DGII)' },
  { code: 'B02', label: 'B02 — Consumo (Gracia DGII)' },
  { code: 'B14', label: 'B14 — Regímenes Especiales' },
  { code: 'B15', label: 'B15 — Gubernamental' },
  { code: 'E31', label: 'E31 — Crédito Fiscal Electrónico (e-CF)' },
  { code: 'E32', label: 'E32 — Consumo Electrónico (e-CF)' },
] as const;

export function ErpCoreWorkspace() {
  const [tab, setTab] = useState<WorkspaceTab>('customers');
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form Clientes
  const [custName, setCustName] = useState('');
  const [custTaxId, setCustTaxId] = useState('');
  const [custClass, setCustClass] = useState<'FINAL_CONSUMER' | 'CREDITO_FISCAL' | 'GUBERNAMENTAL' | 'REGIMEN_ESPECIAL'>('FINAL_CONSUMER');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');

  // Form Catálogo
  const [itemSku, setItemSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [itemType, setItemType] = useState<'PRODUCT' | 'SERVICE'>('PRODUCT');
  const [itemPrice, setItemPrice] = useState('1000.00');
  const [itemTax, setItemTax] = useState<ItemRecord['taxCategory']>('STANDARD');

  // Form Facturación
  const [invCustomerId, setInvCustomerId] = useState('');
  const [invDocType, setInvDocType] = useState('B02');
  const [invItemId, setInvItemId] = useState('');
  const [invQty, setInvQty] = useState('1');
  const [invLineName, setInvLineName] = useState('Servicio de consultoría');
  const [invUnitPrice, setInvUnitPrice] = useState('1000.00');
  const [invTax, setInvTax] = useState<ItemRecord['taxCategory']>('STANDARD');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [custData, itemData, invData] = await Promise.all([
        apiGet<CustomerRecord[]>('/v1/customers?companyId=default-company'),
        apiGet<ItemRecord[]>('/v1/items?companyId=default-company'),
        apiGet<InvoiceRecord[]>('/v1/sales/invoices?companyId=default-company'),
      ]);
      setCustomers(custData);
      setItems(itemData);
      setInvoices(invData);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar datos del ERP.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectItemForInvoice = (itemId: string) => {
    setInvItemId(itemId);
    const found = items.find((it) => it.id === itemId);
    if (found) {
      setInvLineName(found.name);
      setInvUnitPrice(found.unitPrice);
      setInvTax(found.taxCategory);
    }
  };

  const [rncLookupLoading, setRncLookupLoading] = useState(false);

  const handleLookupRnc = async () => {
    const clean = custTaxId.replace(/\D+/g, '');
    if (clean.length !== 9 && clean.length !== 11) {
      setErrorMsg('Ingresa un RNC de 9 dígitos o una Cédula de 11 dígitos para buscar en DGII.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setRncLookupLoading(true);
    try {
      const found = await apiGet<{
        taxId: string;
        legalName: string;
        commercialName?: string;
        status: string;
        paymentRegime?: string;
      }>(`/v1/fiscal/rnc/${clean}`);
      setCustName(found.legalName);
      if (clean.length === 9) {
        setCustClass('CREDITO_FISCAL');
      }
      if (found.status !== 'ACTIVO') {
        setErrorMsg(
          `⚠️ Atención: ${found.legalName} (${found.taxId}) figura con estado "${found.status}" en el padrón DGII.`,
        );
      } else {
        setSuccessMsg(
          `DGII: ${found.legalName} (${found.status}${found.paymentRegime ? ` · ${found.paymentRegime}` : ''}).`,
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se encontró el RNC/Cédula en el padrón DGII sincronizado.',
      );
    } finally {
      setRncLookupLoading(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const created = await apiPost<CustomerRecord>('/v1/customers', {
        companyId: 'default-company',
        legalName: custName,
        taxId: custTaxId.trim() || undefined,
        fiscalClassification: custClass,
        defaultEcfType: custClass === 'CREDITO_FISCAL' ? 'E31' : 'E32',
        email: custEmail.trim() || undefined,
        phone: custPhone.trim() || undefined,
      });
      setCustName('');
      setCustTaxId('');
      setCustEmail('');
      setCustPhone('');
      setSuccessMsg(`Cliente "${created.legalName}" creado correctamente.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear el cliente.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditItem = (it: ItemRecord) => {
    setEditingItemId(it.id);
    setItemSku(it.sku);
    setItemName(it.name);
    setItemCategory(it.category ?? '');
    setItemImageUrl(it.imageUrl ?? '');
    setItemType(it.itemType);
    setItemPrice(Number(it.unitPrice).toFixed(2));
    setItemTax(it.taxCategory);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setItemSku('');
    setItemName('');
    setItemCategory('');
    setItemImageUrl('');
    setItemType('PRODUCT');
    setItemPrice('1000.00');
    setItemTax('STANDARD');
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const category = itemCategory.trim();
      const imageUrl = itemImageUrl.trim();
      if (editingItemId) {
        const updated = await apiPatch<ItemRecord>(`/v1/items/${editingItemId}`, {
          name: itemName,
          category: category || null,
          imageUrl: imageUrl || null,
          unitPrice: itemPrice,
          taxCategory: itemTax,
        });
        setBrokenImages((prev) => ({ ...prev, [updated.id]: false }));
        resetItemForm();
        setSuccessMsg(`Artículo "${updated.name}" (${updated.sku}) actualizado.`);
      } else {
        const created = await apiPost<ItemRecord>('/v1/items', {
          companyId: 'default-company',
          sku: itemSku,
          name: itemName,
          category: category || undefined,
          imageUrl: imageUrl || undefined,
          itemType,
          unitPrice: itemPrice,
          taxCategory: itemTax,
        });
        resetItemForm();
        setSuccessMsg(`Artículo "${created.name}" (${created.sku}) guardado.`);
      }
      await loadAll();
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

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const selectedItem = items.find((it) => it.id === invItemId);
      const created = await apiPost<InvoiceRecord>('/v1/sales/invoices', {
        companyId: 'default-company',
        customerId: invCustomerId || undefined,
        documentType: invDocType,
        currency: 'DOP',
        paymentType: '1',
        lines: [
          {
            itemId: selectedItem?.id,
            name: invLineName,
            itemType: selectedItem?.itemType ?? 'SERVICE',
            quantity: invQty,
            unitPrice: invUnitPrice,
            taxCategory: invTax,
          },
        ],
      });
      setSuccessMsg(`Factura ${created.eNcf} emitida por RD$${created.grandTotal}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo emitir la factura.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreditNote = async (invoice: InvoiceRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const note = await apiPost<InvoiceRecord>(`/v1/sales/invoices/${invoice.id}/credit-note`, {
        modificationCode: '1',
        reason: `Anulación de comprobante ${invoice.eNcf} desde Rubro Web`,
      });
      setSuccessMsg(`Nota de crédito ${note.eNcf} emitida para ${invoice.eNcf}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo emitir la nota de crédito (verifica que exista un rango B04/E34 activo).',
      );
    }
  };

  return (
    <Card
      title="Clientes y Facturación"
      subtitle="Administra tus clientes y emite facturas NCF o e-CF con descarga de PDF. Los productos se gestionan en el menú Productos."
    >
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_SALES_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('customers');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'customers' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Clientes ({customers.length})
          </button>
          <a
            href="/productos"
            className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Productos ({items.length}) ↗
          </a>
          <button
            type="button"
            onClick={() => {
              setTab('invoices');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'invoices' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Facturación ({invoices.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {loading ? 'Actualizando...' : 'Recargar todo'}
        </button>
      </div>

      {errorMsg ? (
        <div className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </div>
      ) : null}
      {successMsg ? (
        <div className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {successMsg}
        </div>
      ) : null}

      {tab === 'customers' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateCustomer(e)}
            className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre o razón social *</label>
              <input
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Colmado La Esperanza SRL"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">RNC o Cédula</label>
              <div className="mt-1 flex gap-1.5">
                <input
                  value={custTaxId}
                  onChange={(e) => setCustTaxId(e.target.value)}
                  placeholder="131000001 (B01/E31)"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleLookupRnc()}
                  disabled={rncLookupLoading}
                  className="shrink-0 rounded-md border border-emerald-600 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {rncLookupLoading ? '...' : 'Buscar DGII'}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Clasificación fiscal</label>
              <select
                value={custClass}
                onChange={(e) => setCustClass(e.target.value as typeof custClass)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="FINAL_CONSUMER">Consumidor Final (B02/E32)</option>
                <option value="CREDITO_FISCAL">Crédito Fiscal (B01/E31)</option>
                <option value="REGIMEN_ESPECIAL">Régimen Especial (B14/E44)</option>
                <option value="GUBERNAMENTAL">Gubernamental (B15/E45)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Correo electrónico</label>
              <input
                type="email"
                value={custEmail}
                onChange={(e) => setCustEmail(e.target.value)}
                placeholder="facturacion@cliente.com.do"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Teléfono</label>
              <input
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="809-555-0100"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 sm:w-auto"
              >
                {submitting ? 'Guardando...' : 'Crear cliente'}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Razón social</th>
                  <th className="py-2 pr-3 font-medium">RNC / Cédula</th>
                  <th className="py-2 pr-3 font-medium">Clasificación</th>
                  <th className="py-2 pr-3 font-medium">Contacto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-500">
                      No hay clientes registrados aún.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="text-slate-700">
                      <td className="py-2 pr-3 font-semibold text-slate-900">{c.legalName}</td>
                      <td className="py-2 pr-3 font-mono text-[11px]">{c.taxId ?? '—'}</td>
                      <td className="py-2 pr-3">
                        <Badge tone="info">{c.fiscalClassification}</Badge>
                      </td>
                      <td className="py-2 pr-3">{c.email ?? c.phone ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'items' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateItem(e)}
            className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">SKU *</label>
              <input
                required
                disabled={Boolean(editingItemId)}
                value={itemSku}
                onChange={(e) => setItemSku(e.target.value)}
                placeholder="SERV-001"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Nombre *</label>
              <input
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Soporte técnico mensual"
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
            <div className="lg:col-span-2">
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
                  onClick={resetItemForm}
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
                    : 'Agregar al catálogo'}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Artículo</th>
                  <th className="py-2 pr-3 font-medium">Categoría</th>
                  <th className="py-2 pr-3 font-medium">Tipo</th>
                  <th className="py-2 pr-3 font-medium">ITBIS</th>
                  <th className="py-2 pr-3 font-medium text-right">Precio (DOP)</th>
                  <th className="py-2 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-slate-500">
                      No hay productos ni servicios registrados aún.
                    </td>
                  </tr>
                ) : (
                  items.map((it) => {
                    const showImage = Boolean(it.imageUrl && !brokenImages[it.id]);
                    const initials = it.name.trim().slice(0, 2).toUpperCase();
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
                              <div className="font-mono text-[10px] text-slate-400">{it.sku}</div>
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
                          <Badge tone="neutral">{TAX_LABELS[it.taxCategory]}</Badge>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">RD${it.unitPrice}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => startEditItem(it)}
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
      ) : null}

      {tab === 'invoices' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateInvoice(e)}
            className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Tipo de comprobante</label>
              <select
                value={invDocType}
                onChange={(e) => setInvDocType(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {INVOICE_TYPES.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cliente</label>
              <select
                value={invCustomerId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setInvCustomerId(nextId);
                  const cust = customers.find((c) => c.id === nextId);
                  const isElectronic = invDocType.startsWith('E');
                  const map: Record<string, string> = isElectronic
                    ? {
                        CREDITO_FISCAL: 'E31',
                        REGIMEN_ESPECIAL: 'E44',
                        GUBERNAMENTAL: 'E45',
                        FINAL_CONSUMER: 'E32',
                      }
                    : {
                        CREDITO_FISCAL: 'B01',
                        REGIMEN_ESPECIAL: 'B14',
                        GUBERNAMENTAL: 'B15',
                        FINAL_CONSUMER: 'B02',
                      };
                  setInvDocType(map[cust?.fiscalClassification ?? 'FINAL_CONSUMER'] ?? (isElectronic ? 'E32' : 'B02'));
                }}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Consumidor final (sin cliente)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.legalName} {c.taxId ? `(${c.taxId})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cargar desde catálogo (opcional)</label>
              <select
                value={invItemId}
                onChange={(e) => handleSelectItemForInvoice(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Concepto manual</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} — {it.name} (RD${it.unitPrice})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Concepto *</label>
              <input
                required
                value={invLineName}
                onChange={(e) => setInvLineName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Cantidad</label>
                <input
                  required
                  value={invQty}
                  onChange={(e) => setInvQty(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Precio (DOP)</label>
                <input
                  required
                  value={invUnitPrice}
                  onChange={(e) => setInvUnitPrice(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700">ITBIS</label>
                <select
                  value={invTax}
                  onChange={(e) => setInvTax(e.target.value as ItemRecord['taxCategory'])}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="STANDARD">18%</option>
                  <option value="REDUCED">16%</option>
                  <option value="ZERO">0%</option>
                  <option value="EXEMPT">Exento</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {submitting ? 'Emitiendo...' : 'Emitir factura'}
              </button>
            </div>
          </form>

          <p className="text-[11px] text-slate-500">
            Requiere un rango fiscal activo en la sección superior para el tipo seleccionado (ej. <code>B01</code>, <code>B02</code>, <code>E31</code> o <code>E32</code>).
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Comprobante</th>
                  <th className="py-2 pr-3 font-medium">Cliente</th>
                  <th className="py-2 pr-3 font-medium">Estado</th>
                  <th className="py-2 pr-3 font-medium text-right">Total</th>
                  <th className="py-2 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">
                      No hay facturas emitidas aún.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const isCreditNote = inv.documentType === 'B04' || inv.documentType === 'E34';
                    return (
                      <tr key={inv.id} className="text-slate-700">
                        <td className="py-2 pr-3">
                          <div className="font-mono text-[11px] font-semibold text-slate-900">
                            {inv.eNcf}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {inv.isElectronic ? 'e-CF' : 'Serie B'} · {inv.issueDate.slice(0, 10)}
                          </div>
                        </td>
                        <td className="py-2 pr-3">
                          {inv.buyerLegalName ?? 'Consumidor Final'}
                          {inv.buyerTaxId ? (
                            <span className="ml-1 font-mono text-[10px] text-slate-400">
                              ({inv.buyerTaxId})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge tone={inv.status === 'ACCEPTED' ? 'success' : 'info'}>
                            {inv.status}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-semibold text-slate-900">
                          {inv.currency} ${inv.grandTotal}
                        </td>
                        <td className="py-2 text-right space-x-1.5 whitespace-nowrap">
                          <a
                            href={apiUrl(`/v1/sales/invoices/${inv.id}/pdf`)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            PDF
                          </a>
                          {!isCreditNote ? (
                            <button
                              type="button"
                              onClick={() => void handleCreditNote(inv)}
                              className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                            >
                              Nota Crédito
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
