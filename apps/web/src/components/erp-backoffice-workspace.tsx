'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { QueryTabSync } from './query-tab-sync';

type BackofficeTab = 'suppliers' | 'employees' | 'accounting';
const VALID_BACKOFFICE_TABS: readonly BackofficeTab[] = ['suppliers', 'employees', 'accounting'];

interface SupplierRecord {
  id: string;
  legalName: string;
  supplierType: 'FORMAL' | 'INFORMAL' | 'FOREIGN';
  taxId?: string;
  email?: string;
  phone?: string;
  defaultItbisRetentionPercent: string;
  defaultIsrRetentionPercent: string;
}

interface EmployeeRecord {
  id: string;
  firstName: string;
  lastName: string;
  cedula: string;
  position: string;
  department: string;
  monthlySalaryDop: string;
  payFrequency: 'BIWEEKLY' | 'MONTHLY';
  status: string;
}

interface AccountRecord {
  id: string;
  code: string;
  name: string;
  category: string;
  normalBalance: string;
}

interface JournalEntryRecord {
  id: string;
  entryNumber: string;
  entryDate: string;
  sourceType: string;
  description: string;
  totalDebit: string;
  totalCredit: string;
}

export function ErpBackofficeWorkspace() {
  const [tab, setTab] = useState<BackofficeTab>('suppliers');
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [entries, setEntries] = useState<JournalEntryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form Proveedores
  const [supName, setSupName] = useState('');
  const [supTaxId, setSupTaxId] = useState('');
  const [supType, setSupType] = useState<'FORMAL' | 'INFORMAL' | 'FOREIGN'>('FORMAL');
  const [supEmail, setSupEmail] = useState('');

  // Form Empleados
  const [empFirst, setEmpFirst] = useState('');
  const [empLast, setEmpLast] = useState('');
  const [empCedula, setEmpCedula] = useState('');
  const [empPos, setEmpPos] = useState('');
  const [empSalary, setEmpSalary] = useState('35000.00');
  const [empFreq, setEmpFreq] = useState<'MONTHLY' | 'BIWEEKLY'>('BIWEEKLY');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [supData, empData, accData, entryData] = await Promise.all([
        apiGet<SupplierRecord[]>('/v1/suppliers?companyId=default-company'),
        apiGet<EmployeeRecord[]>('/v1/hr/employees?companyId=default-company'),
        apiGet<AccountRecord[]>('/v1/accounting/accounts?companyId=default-company'),
        apiGet<JournalEntryRecord[]>('/v1/accounting/journal-entries?companyId=default-company'),
      ]);
      setSuppliers(supData);
      setEmployees(empData);
      setAccounts(accData);
      setEntries(entryData);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar módulos de back-office.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const created = await apiPost<SupplierRecord>('/v1/suppliers', {
        companyId: 'default-company',
        legalName: supName,
        supplierType: supType,
        taxId: supTaxId.trim() || undefined,
        email: supEmail.trim() || undefined,
      });
      setSupName('');
      setSupTaxId('');
      setSupEmail('');
      setSuccessMsg(`Proveedor "${created.legalName}" guardado en PostgreSQL.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear el proveedor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const created = await apiPost<EmployeeRecord>('/v1/hr/employees', {
        companyId: 'default-company',
        firstName: empFirst,
        lastName: empLast,
        cedula: empCedula,
        position: empPos,
        department: 'GENERAL',
        hireDate: new Date().toISOString().slice(0, 10),
        monthlySalaryDop: empSalary,
        payFrequency: empFreq,
      });
      setEmpFirst('');
      setEmpLast('');
      setEmpCedula('');
      setEmpPos('');
      setSuccessMsg(`Empleado "${created.firstName} ${created.lastName}" registrado.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar el empleado.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedAccounts = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const seeded = await apiPost<AccountRecord[]>('/v1/accounting/accounts/seed', {
        companyId: 'default-company',
      });
      setSuccessMsg(`Catálogo estándar PyME RD inicializado (${seeded.length} cuentas).`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo inicializar el catálogo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Proveedores, Empleados y Contabilidad"
      subtitle="Gestiona proveedores, nómina base y catálogo/libro diario con persistencia en PostgreSQL."
    >
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_BACKOFFICE_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('suppliers');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'suppliers'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Proveedores ({suppliers.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('employees');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'employees'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Empleados ({employees.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('accounting');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'accounting'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Contabilidad ({accounts.length} cuentas · {entries.length} asientos)
          </button>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {loading ? 'Actualizando...' : 'Recargar'}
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

      {tab === 'suppliers' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateSupplier(e)}
            className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Razón social *</label>
              <input
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Distribuidora Nacional SRL"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">RNC / Cédula</label>
              <input
                value={supTaxId}
                onChange={(e) => setSupTaxId(e.target.value)}
                placeholder="101001577"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tipo</label>
              <select
                value={supType}
                onChange={(e) => setSupType(e.target.value as typeof supType)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="FORMAL">Formal</option>
                <option value="INFORMAL">Informal (B11/E41)</option>
                <option value="FOREIGN">Exterior (609/E47)</option>
              </select>
            </div>
            <div className="flex flex-col justify-between gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Correo</label>
                <input
                  type="email"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="cuentas@proveedor.com.do"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Guardando...' : 'Crear proveedor'}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Proveedor</th>
                  <th className="py-2 pr-3 font-medium">RNC / Cédula</th>
                  <th className="py-2 pr-3 font-medium">Tipo</th>
                  <th className="py-2 font-medium">Correo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-500">
                      No hay proveedores registrados aún.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.id} className="text-slate-700">
                      <td className="py-2 pr-3 font-semibold text-slate-900">{s.legalName}</td>
                      <td className="py-2 pr-3 font-mono text-[11px]">{s.taxId ?? '—'}</td>
                      <td className="py-2 pr-3">
                        <Badge tone="info">{s.supplierType}</Badge>
                      </td>
                      <td className="py-2">{s.email ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'employees' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateEmployee(e)}
            className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Nombre *</label>
              <input
                required
                value={empFirst}
                onChange={(e) => setEmpFirst(e.target.value)}
                placeholder="Juan"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Apellido *</label>
              <input
                required
                value={empLast}
                onChange={(e) => setEmpLast(e.target.value)}
                placeholder="Pérez"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cédula JCE (11 dígitos) *</label>
              <input
                required
                value={empCedula}
                onChange={(e) => setEmpCedula(e.target.value)}
                placeholder="001-0000000-1"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cargo *</label>
              <input
                required
                value={empPos}
                onChange={(e) => setEmpPos(e.target.value)}
                placeholder="Contador"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Salario mensual (DOP) *</label>
              <input
                required
                value={empSalary}
                onChange={(e) => setEmpSalary(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Frecuencia</label>
              <select
                value={empFreq}
                onChange={(e) => setEmpFreq(e.target.value as 'MONTHLY' | 'BIWEEKLY')}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="BIWEEKLY">Quincenal</option>
                <option value="MONTHLY">Mensual</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Guardando...' : 'Registrar empleado'}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Empleado</th>
                  <th className="py-2 pr-3 font-medium">Cédula</th>
                  <th className="py-2 pr-3 font-medium">Cargo</th>
                  <th className="py-2 pr-3 font-medium">Frecuencia</th>
                  <th className="py-2 font-medium text-right">Salario mensual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">
                      No hay empleados registrados aún.
                    </td>
                  </tr>
                ) : (
                  employees.map((e) => (
                    <tr key={e.id} className="text-slate-700">
                      <td className="py-2 pr-3 font-semibold text-slate-900">
                        {e.firstName} {e.lastName}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px]">{e.cedula}</td>
                      <td className="py-2 pr-3">{e.position}</td>
                      <td className="py-2 pr-3">
                        <Badge tone="neutral">
                          {e.payFrequency === 'BIWEEKLY' ? 'Quincenal' : 'Mensual'}
                        </Badge>
                      </td>
                      <td className="py-2 text-right font-mono">
                        RD${Number(e.monthlySalaryDop).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'accounting' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <span className="text-slate-600">
              Catálogo estándar PyME RD ({accounts.length} cuentas cargadas) y Libro Diario (
              {entries.length} asientos).
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSeedAccounts()}
              className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Inicializar catálogo RD
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="overflow-x-auto">
              <div className="mb-2 text-xs font-semibold text-slate-700">Catálogo de cuentas</div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-2 font-medium">Código</th>
                    <th className="py-1.5 pr-2 font-medium">Nombre</th>
                    <th className="py-1.5 font-medium">Tipo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-center text-slate-500">
                        Haz clic en &quot;Inicializar catálogo RD&quot;.
                      </td>
                    </tr>
                  ) : (
                    accounts.map((a) => (
                      <tr key={a.id} className="text-slate-700">
                        <td className="py-1.5 pr-2 font-mono text-[11px]">{a.code}</td>
                        <td className="py-1.5 pr-2 font-medium text-slate-900">{a.name}</td>
                        <td className="py-1.5">
                          <Badge tone="neutral">{a.category}</Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <div className="mb-2 text-xs font-semibold text-slate-700">Libro Diario</div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-2 font-medium">Asiento</th>
                    <th className="py-1.5 pr-2 font-medium">Descripción</th>
                    <th className="py-1.5 font-medium text-right">Débito / Crédito</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-center text-slate-500">
                        Sin asientos registrados todavía.
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry) => (
                      <tr key={entry.id} className="text-slate-700">
                        <td className="py-1.5 pr-2 font-mono text-[11px]">{entry.entryNumber}</td>
                        <td className="py-1.5 pr-2">{entry.description}</td>
                        <td className="py-1.5 text-right font-mono">
                          RD${entry.totalDebit} / RD${entry.totalCredit}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
