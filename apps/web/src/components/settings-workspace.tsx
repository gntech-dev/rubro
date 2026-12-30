'use client';

import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';

type SettingsTab = 'company' | 'branches' | 'members' | 'certificates';

interface CompanyView {
  electronicInvoicingEnabled: boolean;
  id: string;
  legalName: string;
  tradeName?: string | null;
  taxId: string;
  taxRegime: string;
  defaultCurrency: 'DOP' | 'USD';
  timezone: string;
}

interface BranchView {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  isMain: boolean;
  isActive: boolean;
}

interface MemberView {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export function SettingsWorkspace() {
  const [tab, setTab] = useState<SettingsTab>('company');
  const [company, setCompany] = useState<CompanyView | null>(null);
  const [branches, setBranches] = useState<BranchView[]>([]);
  const [members, setMembers] = useState<MemberView[]>([]);

  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [electronic, setElectronic] = useState(true);
  const [taxRegime, setTaxRegime] = useState('ORDINARIO');
  const [currency, setCurrency] = useState<'DOP' | 'USD'>('DOP');

  const [brCode, setBrCode] = useState('');
  const [brName, setBrName] = useState('');
  const [brAddress, setBrAddress] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [comp, br, mem] = await Promise.allSettled([
        apiGet<CompanyView>('/v1/identity/company'),
        apiGet<BranchView[]>('/v1/identity/branches'),
        apiGet<MemberView[]>('/v1/identity/members'),
      ]);
      if (comp.status === 'fulfilled') {
        setCompany(comp.value);
        setLegalName(comp.value.legalName);
        setTradeName(comp.value.tradeName ?? '');
        setTaxId(comp.value.taxId);
        setElectronic(comp.value.electronicInvoicingEnabled ?? true);
        setTaxRegime(comp.value.taxRegime);
        setCurrency(comp.value.defaultCurrency);
      }
      if (br.status === 'fulfilled') setBranches(br.value);
      if (mem.status === 'fulfilled') setMembers(mem.value);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar configuración.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const updated = await apiPost<CompanyView>('/v1/identity/company', {
        legalName,
        tradeName,
        taxId,
        taxRegime,
        electronicInvoicingEnabled: electronic,
        defaultCurrency: currency,
      });
      setCompany(updated);
      setSuccessMsg('Datos de la empresa guardados correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar la empresa.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const created = await apiPost<BranchView>('/v1/identity/branches', {
        code: brCode,
        name: brName,
        address: brAddress || undefined,
      });
      setBrCode('');
      setBrName('');
      setBrAddress('');
      setSuccessMsg(`Sucursal "${created.name}" creada.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la sucursal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="Configuración de la Empresa"
      subtitle="Datos fiscales, sucursales, usuarios con acceso y certificado digital DGII (.p12)."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['company', 'Empresa'],
              ['branches', `Sucursales (${branches.length})`],
              ['members', `Usuarios y Roles (${members.length})`],
              ['certificates', 'Certificado DGII'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {loading ? 'Cargando...' : 'Refrescar'}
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

      {tab === 'company' && (
        <form onSubmit={(e) => void handleSaveCompany(e)} className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <label className="block font-medium text-slate-700">Razón social *</label>
            <input
              required
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700">Nombre comercial</label>
            <input
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700">RNC de la empresa *</label>
            <input
              required
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <label className="block font-medium text-slate-700">Comprobantes en el POS
            <select className="mt-1 w-full rounded-md border p-2" value={electronic ? 'E' : 'B'}
              onChange={e => setElectronic(e.target.value === 'E')}>
              <option value="B">NCF tradicional (serie B)</option>
              <option value="E">e-CF (serie E, pendiente de firma y envío)</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium text-slate-700">Régimen fiscal</label>
              <select
                value={taxRegime}
                onChange={(e) => setTaxRegime(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
              >
                <option value="ORDINARIO">Ordinario</option>
                <option value="RST_INGRESOS">RST Ingresos</option>
                <option value="RST_COMPRAS">RST Compras</option>
                <option value="EXENTO">Exento</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700">Moneda base</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as 'DOP' | 'USD')}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5"
              >
                <option value="DOP">DOP (RD$)</option>
                <option value="USD">USD (US$)</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-between sm:col-span-2">
            <span className="text-[11px] text-slate-500">
              ID empresa: <span className="font-mono">{company?.id ?? '—'}</span>
            </span>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar empresa'}
            </button>
          </div>
        </form>
      )}

      {tab === 'branches' && (
        <div className="space-y-4 text-xs">
          <form
            onSubmit={(e) => void handleCreateBranch(e)}
            className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4"
          >
            <div>
              <label className="block font-medium text-slate-700">Código *</label>
              <input
                required
                value={brCode}
                onChange={(e) => setBrCode(e.target.value)}
                placeholder="SUC-02"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Nombre *</label>
              <input
                required
                value={brName}
                onChange={(e) => setBrName(e.target.value)}
                placeholder="Sucursal Santiago"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Dirección</label>
              <input
                value={brAddress}
                onChange={(e) => setBrAddress(e.target.value)}
                placeholder="Av. Juan Pablo Duarte..."
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Agregar sucursal
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Código</th>
                  <th className="px-3 py-2">Nombre</th>
                  <th className="px-3 py-2">Dirección</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {branches.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                      Sin sucursales registradas.
                    </td>
                  </tr>
                ) : (
                  branches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 font-mono">{b.code}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {b.name} {b.isMain && <Badge tone="info">Principal</Badge>}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{b.address ?? '—'}</td>
                      <td className="px-3 py-2">
                        <Badge tone={b.isActive ? 'success' : 'warning'}>
                          {b.isActive ? 'Activa' : 'Inactiva'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'members' && (
        <div className="space-y-3 text-xs">
          <p className="text-slate-600">
            Usuarios con acceso activo a esta empresa. Nuevos usuarios pueden registrarse desde la
            pantalla de inicio de sesión.
          </p>
          <div className="overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Usuario</th>
                  <th className="px-3 py-2">Correo</th>
                  <th className="px-3 py-2">Rol RBAC</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                      Sin membresías registradas (o sin conexión a PostgreSQL).
                    </td>
                  </tr>
                ) : (
                  members.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-medium text-slate-800">{m.userName}</td>
                      <td className="px-3 py-2 text-slate-600">{m.userEmail}</td>
                      <td className="px-3 py-2">
                        <Badge tone="info">{m.role}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={m.isActive ? 'success' : 'warning'}>
                          {m.isActive ? 'Activo' : 'Suspendido'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'certificates' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <div className="font-semibold">Custodia cifrada de certificado DGII (.p12 / .pfx)</div>
          <p className="mt-1 leading-relaxed">
            Para producción con facturación electrónica <strong>e-CF (Ley 32-23)</strong>, sube tu
            certificado digital únicamente bajo HTTPS / Cloudflare Tunnel mediante{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
              POST /v1/fiscal/certificates
            </code>{' '}
            (se cifra en reposo con <strong>AES-256-GCM</strong>). Nunca versiones archivos{' '}
            <code className="font-mono">.p12</code> ni claves en Git.
          </p>
        </div>
      )}
    </Card>
  );
}
