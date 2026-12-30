'use client';

import { usePermission } from './auth-gate';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';

export interface CustomerListRecord {
  id: string;
  legalName: string;
  taxId?: string;
  taxIdKind?: 'RNC' | 'CEDULA';
  fiscalClassification: string;
  defaultEcfType: string;
  email?: string;
  phone?: string;
}

const CLASSIFICATION_META: Record<
  string,
  { label: string; voucher: string; tone: 'success' | 'info' | 'warning' | 'neutral' }
> = {
  FINAL_CONSUMER: { label: 'Consumidor final', voucher: 'B02 / E32', tone: 'neutral' },
  CREDITO_FISCAL: { label: 'Crédito fiscal', voucher: 'B01 / E31', tone: 'success' },
  REGIMEN_ESPECIAL: { label: 'Régimen especial', voucher: 'B14 / E44', tone: 'info' },
  GUBERNAMENTAL: { label: 'Gubernamental', voucher: 'B15 / E45', tone: 'warning' },
};

export function CustomersPanel({
  companyId,
  customers,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  customers: CustomerListRecord[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const canWrite = usePermission('customers:write');
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');

  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [fiscalClass, setFiscalClass] = useState<
    'FINAL_CONSUMER' | 'CREDITO_FISCAL' | 'REGIMEN_ESPECIAL' | 'GUBERNAMENTAL'
  >('FINAL_CONSUMER');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);

  const stats = useMemo(() => {
    let creditFiscal = 0;
    let finalConsumer = 0;
    let specialGov = 0;
    for (const c of customers) {
      if (c.fiscalClassification === 'CREDITO_FISCAL') creditFiscal += 1;
      else if (c.fiscalClassification === 'FINAL_CONSUMER') finalConsumer += 1;
      else specialGov += 1;
    }
    return {
      total: customers.length,
      creditFiscal,
      finalConsumer,
      specialGov,
    };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (classFilter !== 'ALL' && c.fiscalClassification !== classFilter) return false;
      if (!q) return true;
      return [c.legalName, c.taxId ?? '', c.email ?? '', c.phone ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [customers, search, classFilter]);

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
        taxpayer?: { legalName: string; tradeName?: string; status?: string };
      }>(`/v1/fiscal/rnc/${digits}`);
      if (result.found && result.taxpayer) {
        setLegalName(result.taxpayer.legalName);
        setFiscalClass('CREDITO_FISCAL');
        onSuccess(
          `Contribuyente encontrado: ${result.taxpayer.legalName}${
            result.taxpayer.status ? ` (${result.taxpayer.status})` : ''
          }.`,
        );
      } else {
        onError('No se encontró ese RNC/cédula en el padrón local DGII. Puedes escribir los datos manualmente.');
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
      const cleanedTax = taxId.replace(/[^0-9]/g, '');
      const created = await apiPost<CustomerListRecord>('/v1/customers', {
        companyId,
        legalName: legalName.trim(),
        taxId: cleanedTax || undefined,
        taxIdKind: cleanedTax.length === 11 ? 'CEDULA' : cleanedTax.length === 9 ? 'RNC' : undefined,
        fiscalClassification: fiscalClass,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      onSuccess(`Cliente "${created.legalName}" creado correctamente.`);
      setLegalName('');
      setTaxId('');
      setFiscalClass('FINAL_CONSUMER');
      setEmail('');
      setPhone('');
      setShowForm(false);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo crear el cliente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total clientes</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{stats.total}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Directorio activo</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Crédito fiscal</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
            {stats.creditFiscal}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Comprobante B01 / E31</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Consumidor final</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-800">
            {stats.finalConsumer}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Comprobante B02 / E32</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Especial / Gob.</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-sky-700">{stats.specialGov}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">B14 / B15 / E44 / E45</div>
        </div>
      </div>

      {/* Barra de búsqueda y acción */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nombre, RNC, correo o teléfono…"
            className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            aria-label="Filtrar por clasificación fiscal"
          >
            <option value="ALL">Todas las clasificaciones</option>
            <option value="FINAL_CONSUMER">Consumidor final (B02/E32)</option>
            <option value="CREDITO_FISCAL">Crédito fiscal (B01/E31)</option>
            <option value="REGIMEN_ESPECIAL">Régimen especial (B14/E44)</option>
            <option value="GUBERNAMENTAL">Gubernamental (B15/E45)</option>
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
          {showForm ? 'Cerrar formulario' : '+ Nuevo cliente'}
        </button>
      </div>

      {/* Formulario desplegable */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
        >
          <div className="border-b border-emerald-200/70 pb-2">
            <h3 className="text-sm font-bold text-slate-900">Registrar nuevo cliente</h3>
            <p className="text-[11px] text-slate-600">
              Usa <strong>Buscar DGII</strong> para autocompletar la razón social desde el padrón
              local descargado en{' '}
              <Link href="/fiscal" className="font-semibold text-emerald-700 underline">
                Fiscal y DGII
              </Link>
              .
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">RNC o Cédula</span>
              <div className="mt-1 flex gap-1.5">
                <input
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="131000001 (B01/E31)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleLookupRnc()}
                  disabled={lookupLoading}
                  className="shrink-0 rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {lookupLoading ? '…' : 'Buscar DGII'}
                </button>
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nombre o razón social *</span>
              <input
                required
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Colmado La Esperanza SRL"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Clasificación fiscal</span>
              <select
                value={fiscalClass}
                onChange={(e) => setFiscalClass(e.target.value as typeof fiscalClass)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="FINAL_CONSUMER">Consumidor final (B02/E32)</option>
                <option value="CREDITO_FISCAL">Crédito fiscal (B01/E31)</option>
                <option value="REGIMEN_ESPECIAL">Régimen especial (B14/E44)</option>
                <option value="GUBERNAMENTAL">Gubernamental (B15/E45)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Correo electrónico</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="facturacion@cliente.com.do"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Teléfono</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="809-555-0100"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 sm:w-auto"
              >
                {submitting ? 'Guardando…' : 'Guardar cliente'}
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
              <th className="px-3 py-2.5 font-semibold">Razón social</th>
              <th className="px-3 py-2.5 font-semibold">RNC / Cédula</th>
              <th className="px-3 py-2.5 font-semibold">Clasificación</th>
              <th className="px-3 py-2.5 font-semibold">Contacto</th>
              <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  {customers.length === 0
                    ? 'Aún no hay clientes registrados. Usa "+ Nuevo cliente" para agregar el primero.'
                    : 'No hay clientes que coincidan con el filtro actual.'}
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const meta = CLASSIFICATION_META[c.fiscalClassification] ?? {
                  label: c.fiscalClassification,
                  voucher: c.defaultEcfType || '—',
                  tone: 'info' as const,
                };
                return (
                  <tr key={c.id} className="text-slate-700 transition-colors hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{c.legalName}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">
                      {c.taxId ? (
                        <>
                          <span>{c.taxId}</span>
                          {c.taxIdKind && (
                            <span className="ml-1 text-[10px] text-slate-400">{c.taxIdKind}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={meta.tone}>
                        {meta.label} · {meta.voucher}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-slate-700">{c.email ?? '—'}</div>
                      {c.phone && <div className="text-[10px] text-slate-400">{c.phone}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link
                        href="/ventas?tab=invoices"
                        className="inline-block rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Facturar →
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
