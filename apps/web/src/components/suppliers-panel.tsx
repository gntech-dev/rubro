'use client';

import { usePermission } from './auth-gate';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';

export interface SupplierListRecord {
  id: string;
  legalName: string;
  supplierType: 'FORMAL' | 'INFORMAL' | 'FOREIGN';
  taxId?: string;
  email?: string;
  phone?: string;
  defaultItbisRetentionPercent?: string;
  defaultIsrRetentionPercent?: string;
}

const SUPPLIER_TYPE_META: Record<
  SupplierListRecord['supplierType'],
  { label: string; doc: string; tone: 'success' | 'warning' | 'info' }
> = {
  FORMAL: { label: 'Formal', doc: 'B01 / E31', tone: 'success' },
  INFORMAL: { label: 'Informal', doc: 'B11 / E41', tone: 'warning' },
  FOREIGN: { label: 'Exterior', doc: '609 / E47', tone: 'info' },
};

export function SuppliersPanel({
  companyId,
  suppliers,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  suppliers: SupplierListRecord[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const canWrite = usePermission('suppliers:write');
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | SupplierListRecord['supplierType']>('ALL');

  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [supplierType, setSupplierType] = useState<SupplierListRecord['supplierType']>('FORMAL');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);

  const stats = useMemo(() => {
    let formal = 0;
    let informal = 0;
    let foreign = 0;
    for (const s of suppliers) {
      if (s.supplierType === 'FORMAL') formal += 1;
      else if (s.supplierType === 'INFORMAL') informal += 1;
      else foreign += 1;
    }
    return { total: suppliers.length, formal, informal, foreign };
  }, [suppliers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (typeFilter !== 'ALL' && s.supplierType !== typeFilter) return false;
      if (!q) return true;
      return [s.legalName, s.taxId ?? '', s.email ?? '', s.phone ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [suppliers, search, typeFilter]);

  const handleLookupRnc = async () => {
    const digits = taxId.replace(/[^0-9]/g, '');
    if (digits.length !== 9 && digits.length !== 11) {
      onError('Ingresa un RNC (9 dígitos) o cédula (11 dígitos) válido antes de consultar.');
      return;
    }
    onError(null);
    onSuccess(null);
    setLookupLoading(true);
    try {
      const result = await apiGet<{
        found: boolean;
        taxpayer?: { legalName: string; status?: string };
      }>(`/v1/fiscal/rnc/${digits}`);
      if (result.found && result.taxpayer) {
        setLegalName(result.taxpayer.legalName);
        setSupplierType('FORMAL');
        onSuccess(
          `Contribuyente encontrado: ${result.taxpayer.legalName}${
            result.taxpayer.status ? ` (${result.taxpayer.status})` : ''
          }.`,
        );
      } else {
        onError('No se encontró ese RNC/cédula en el padrón local DGII.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo consultar el padrón DGII.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    setSubmitting(true);
    try {
      const cleanedTax = supplierType === 'FOREIGN' ? taxId.trim() : taxId.replace(/[^0-9]/g, '');
      const created = await apiPost<SupplierListRecord>('/v1/suppliers', {
        companyId,
        legalName: legalName.trim(),
        supplierType,
        taxId: cleanedTax || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      setLegalName('');
      setTaxId('');
      setSupplierType('FORMAL');
      setEmail('');
      setPhone('');
      setShowForm(false);
      onSuccess(`Proveedor "${created.legalName}" creado correctamente.`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo crear el proveedor.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total proveedores</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{stats.total}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Directorio activo</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Formales</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700">{stats.formal}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Comprobante B01 / E31</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Informales</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-amber-700">{stats.informal}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Compras B11 / E41</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Exterior</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-sky-700">{stats.foreign}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Formato 609 / E47</div>
        </div>
      </div>

      {/* Filtros y acción */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar razón social, RNC o correo…"
            className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            aria-label="Filtrar por tipo de proveedor"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Todos los tipos</option>
            <option value="FORMAL">Formal (B01/E31)</option>
            <option value="INFORMAL">Informal (B11/E41)</option>
            <option value="FOREIGN">Exterior (609/E47)</option>
          </select>
        </div>

        <button
          type="button"
          hidden={!canWrite} onClick={() => setShowForm((v) => !v)}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-xs transition ${
            showForm
              ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {showForm ? 'Cerrar formulario' : '+ Nuevo proveedor'}
        </button>
      </div>

      {/* Formulario desplegable */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
        >
          <div className="border-b border-emerald-200/70 pb-2">
            <h3 className="text-sm font-bold text-slate-900">Registrar nuevo proveedor</h3>
            <p className="text-[11px] text-slate-600">
              Consulta el RNC en el padrón local DGII para autocompletar la razón social.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">{supplierType === 'FOREIGN' ? 'Identificación extranjera' : supplierType === 'FORMAL' ? 'RNC / Cédula *' : 'RNC / Cédula'}</span>
              <div className="mt-1 flex gap-1.5">
                <input
                  required={supplierType === 'FORMAL'}
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="101001577"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleLookupRnc()}
                  disabled={lookupLoading || supplierType === 'FOREIGN'}
                  className="shrink-0 rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {lookupLoading ? '…' : 'Buscar DGII'}
                </button>
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Razón social *</span>
              <input
                required
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Distribuidora Nacional SRL"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Tipo</span>
              <select
                value={supplierType}
                onChange={(e) => setSupplierType(e.target.value as typeof supplierType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="FORMAL">Formal (B01/E31)</option>
                <option value="INFORMAL">Informal (B11/E41)</option>
                <option value="FOREIGN">Exterior (609/E47)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Correo</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cuentas@proveedor.com.do"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Teléfono</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="809-555-0200"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 sm:w-auto"
              >
                {submitting ? 'Guardando…' : 'Guardar proveedor'}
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
              <th className="px-3 py-2.5 font-semibold">Proveedor</th>
              <th className="px-3 py-2.5 font-semibold">RNC / Cédula</th>
              <th className="px-3 py-2.5 font-semibold">Tipo</th>
              <th className="px-3 py-2.5 font-semibold">Contacto</th>
              <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  {suppliers.length === 0
                    ? 'Aún no hay proveedores registrados. Usa "+ Nuevo proveedor" para agregar el primero.'
                    : 'No hay proveedores que coincidan con el filtro.'}
                </td>
              </tr>
            ) : (
              filtered.map((s) => {
                const meta = SUPPLIER_TYPE_META[s.supplierType] ?? {
                  label: s.supplierType,
                  doc: '—',
                  tone: 'info' as const,
                };
                return (
                  <tr key={s.id} className="text-slate-700 hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{s.legalName}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{s.taxId ?? '—'}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={meta.tone}>
                        {meta.label} · {meta.doc}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{s.email ?? '—'}</div>
                      {s.phone && <div className="text-[10px] text-slate-400">{s.phone}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link
                        href="/compras?tab=orders"
                        className="inline-block rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Órdenes →
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
