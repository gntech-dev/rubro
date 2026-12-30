'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { QueryTabSync } from './query-tab-sync';

type SettingsTab = 'company' | 'branches' | 'members' | 'certificates';
const VALID_SETTINGS_TABS: readonly SettingsTab[] = ['company', 'branches', 'members', 'certificates'];

interface CompanyView {
  electronicInvoicingEnabled: boolean;
  id: string;
  legalName: string;
  tradeName?: string | null;
  taxId: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
  taxRegime: string;
  defaultCurrency: 'DOP' | 'USD';
  timezone: string;
}

interface DgiiLookupView {
  taxId: string;
  legalName: string;
  tradeName?: string | null;
  status?: string | null;
  paymentRegime?: string | null;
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
  branchId?: string | null;
  userEmail: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export function SettingsWorkspace() {
  const [tab, setTab] = useState<SettingsTab>('company');
  const [company, setCompany] = useState<CompanyView | null>(null);
  const [branches, setBranches] = useState<BranchView[]>([]);
  const [newRole, setNewRole] = useState('CASHIER');
  const [members, setMembers] = useState<MemberView[]>([]);

  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoBroken, setLogoBroken] = useState(false);
  const [electronic, setElectronic] = useState(true);
  const [taxRegime, setTaxRegime] = useState('ORDINARIO');
  const [currency, setCurrency] = useState<'DOP' | 'USD'>('DOP');
  const [validatingRnc, setValidatingRnc] = useState(false);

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
      const errors: string[] = [];
      if (comp.status === 'fulfilled') {
        setCompany(comp.value);
        setLegalName(comp.value.legalName);
        setTradeName(comp.value.tradeName ?? '');
        setTaxId(comp.value.taxId);
        setAddress(comp.value.address ?? '');
        setPhone(comp.value.phone ?? '');
        setEmail(comp.value.email ?? '');
        setLogoUrl(comp.value.logoUrl ?? '');
        setLogoBroken(false);
        setElectronic(comp.value.electronicInvoicingEnabled ?? true);
        setTaxRegime(comp.value.taxRegime);
        setCurrency(comp.value.defaultCurrency);
      } else {
        errors.push(
          `Empresa: ${comp.reason instanceof Error ? comp.reason.message : 'No se pudieron cargar los datos de la empresa.'}`,
        );
      }
      if (br.status === 'fulfilled') {
        setBranches(br.value);
      } else {
        errors.push(
          `Sucursales: ${br.reason instanceof Error ? br.reason.message : 'No se pudieron cargar las sucursales.'}`,
        );
      }
      if (mem.status === 'fulfilled') {
        setMembers(mem.value);
      } else {
        errors.push(
          `Usuarios: ${mem.reason instanceof Error ? mem.reason.message : 'No se pudieron cargar los usuarios.'}`,
        );
      }
      setErrorMsg(errors.length > 0 ? errors.join(' · ') : null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar configuración.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const createMember = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const input = new FormData(form);
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiPost('/v1/identity/members', {
        name: input.get('name'), email: input.get('email'), password: input.get('password'),
        role: newRole, branchId: input.get('branch') === 'all' ? undefined : input.get('branch') || undefined,
      });
      form.reset();
      setNewRole('CASHIER');
      setSuccessMsg('Usuario creado. Ya puede iniciar sesión con su correo.');
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'No se pudo crear el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const handleValidateRnc = async () => {
    const clean = taxId.replace(/\D+/g, '');
    if (clean.length !== 9 && clean.length !== 11) {
      setErrorMsg('Indica un RNC (9 dígitos) o cédula (11 dígitos) válido antes de consultar.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setValidatingRnc(true);
    try {
      const found = await apiGet<DgiiLookupView>(`/v1/fiscal/rnc/${encodeURIComponent(clean)}`);
      setTaxId(found.taxId);
      if (found.legalName) setLegalName(found.legalName);
      if (found.tradeName) setTradeName(found.tradeName);
      setSuccessMsg(
        `RNC encontrado en padrón DGII: ${found.legalName}${found.status ? ` (${found.status})` : ''}.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se encontró el RNC en el padrón DGII local.',
      );
    } finally {
      setValidatingRnc(false);
    }
  };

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
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        logoUrl: logoUrl.trim() || null,
        taxRegime,
        electronicInvoicingEnabled: electronic,
        defaultCurrency: currency,
      });
      setCompany(updated);
      setLogoBroken(false);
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

  const settingsMeta = {
    company: {
      title: 'Datos de la empresa',
      subtitle: 'Razón social, RNC validado, dirección fiscal, contacto, logotipo y modalidad de facturación.',
    },
    branches: {
      title: `Sucursales (${branches.length})`,
      subtitle: 'Administración de sucursales y puntos de operación.',
    },
    members: {
      title: `Usuarios y permisos (${members.length})`,
      subtitle: 'Gestión de usuarios con acceso y roles asignados en la empresa.',
    },
    certificates: {
      title: 'Certificado digital e-CF',
      subtitle: 'Carga y administración del certificado digital DGII (.p12) para firma electrónica.',
    },
  }[tab];

  return (
    <Card title={settingsMeta.title} subtitle={settingsMeta.subtitle}>
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_SETTINGS_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex items-center justify-end gap-2">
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
        <div role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div role="status" className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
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
              placeholder="Mi Empresa SRL"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700">Nombre comercial</label>
            <input
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              placeholder="Nombre visible al cliente"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700">RNC de la empresa *</label>
            <div className="mt-1 flex gap-2">
              <input
                required
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="101001577"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
              <button
                type="button"
                disabled={validatingRnc}
                onClick={() => void handleValidateRnc()}
                className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {validatingRnc ? 'Consultando...' : 'Validar RNC'}
              </button>
            </div>
          </div>
          <label className="block font-medium text-slate-700">Modalidad de facturación
            <select className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5" value={electronic ? 'E' : 'B'}
              onChange={e => setElectronic(e.target.value === 'E')}>
              <option value="B">NCF tradicional (serie B)</option>
              <option value="E">e-CF (serie E, pendiente de firma y envío)</option>
            </select>
          </label>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700">Dirección fiscal</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Av. Winston Churchill #100, Santo Domingo, RD"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700">Teléfono</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="809-555-0100"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700">Correo electrónico</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="facturacion@miempresa.com.do"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700">Logotipo (URL https:// o /ruta)</label>
            <div className="mt-1 flex items-center gap-3">
              <input
                value={logoUrl}
                onChange={(e) => { setLogoUrl(e.target.value); setLogoBroken(false); }}
                placeholder="https://cdn.miempresa.com.do/logo.png"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
              {logoUrl.trim() && !logoBroken && (
                <img
                  src={logoUrl.trim()}
                  alt="Vista previa del logotipo"
                  onError={() => setLogoBroken(true)}
                  className="h-9 w-9 shrink-0 rounded border border-slate-200 bg-white object-contain"
                />
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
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
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
            <div className="mb-1.5 font-semibold text-slate-700">
              Comprobantes predeterminados según modalidad ({electronic ? 'Serie E · e-CF' : 'Serie B · NCF'})
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 sm:grid-cols-4">
              <div>Consumidor final: <strong className="font-mono text-slate-900">{electronic ? 'E32' : 'B02'}</strong></div>
              <div>Crédito fiscal: <strong className="font-mono text-slate-900">{electronic ? 'E31' : 'B01'}</strong></div>
              <div>Régimen especial: <strong className="font-mono text-slate-900">{electronic ? 'E44' : 'B14'}</strong></div>
              <div>Gubernamental: <strong className="font-mono text-slate-900">{electronic ? 'E45' : 'B15'}</strong></div>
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
          <details className="rounded-lg border border-slate-200 p-4">
            <summary className="cursor-pointer font-semibold text-emerald-800">Agregar usuario</summary>
            <form onSubmit={createMember} className="mt-4 grid gap-3 sm:grid-cols-2 [&_input]:mt-1 [&_input]:w-full [&_input]:rounded [&_input]:border [&_input]:p-2 [&_select]:mt-1 [&_select]:w-full [&_select]:rounded [&_select]:border [&_select]:p-2">
              <label>Nombre completo<input name="name" autoComplete="off" required minLength={2} /></label>
              <label>Correo de acceso<input type="email" name="email" autoComplete="off" required /></label>
              <label>Contraseña inicial<input type="password" name="password" autoComplete="new-password" required minLength={8} /></label>
              <label>Rol del usuario
                <select value={newRole} onChange={e => setNewRole(e.target.value)}>
                  <option value="CASHIER">Caja</option>
                  <option value="WAREHOUSE">Almacén</option>
                  <option value="SALES">Ventas</option>
                  <option value="ACCOUNTANT">Contabilidad</option>
                  <option value="HR">Recursos humanos</option>
                  <option value="ADMIN">Administración completa</option>
                </select>
              </label>
              {['CASHIER', 'WAREHOUSE'].includes(newRole) && (
                <label>Sucursal asignada
                  <select required name="branch" defaultValue="">
                    <option disabled value="">Elige el alcance</option>
                    {branches.filter(b => b.isActive).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    <option value="all">Toda la empresa</option>
                  </select>
                </label>
              )}
              <p className="self-center text-slate-600">
                {['CASHIER', 'WAREHOUSE'].includes(newRole)
                  ? 'Una sucursal limita los almacenes disponibles y excluye reportes globales. El catálogo sigue siendo común.'
                  : 'Este rol aplica a toda la empresa.'}
              </p>
              <button disabled={saving} className="rounded-lg bg-emerald-700 p-2.5 font-semibold text-white disabled:opacity-50">
                {saving ? 'Guardando…' : 'Crear usuario'}
              </button>
            </form>
          </details>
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
                        <div className="mt-1 text-slate-600">{m.branchId
                          ? branches.find(b => b.id === m.branchId)?.name ?? 'Sucursal asignada'
                          : 'Toda la empresa'}</div>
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
