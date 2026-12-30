'use client';

import { Badge, Card } from '@rubro/ui';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiGet, apiPost } from '../lib/api';
import { AccountingPanel } from './accounting-panel';
import { useAuthSession } from './auth-gate';
import { EmployeesPanel } from './employees-panel';
import { QueryTabSync } from './query-tab-sync';
import { SuppliersPanel } from './suppliers-panel';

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
  const { companyId } = useAuthSession();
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

  const generation = useRef(0);
  const loadAll = useCallback(async () => {
    const request = ++generation.current;
    const company = encodeURIComponent(companyId || 'default-company');
    setLoading(true);
    try {
      if (tab === 'suppliers') {
        const supData = await apiGet<SupplierRecord[]>(`/v1/suppliers?companyId=${company}`);
        if (request !== generation.current) return;
        setSuppliers(supData);
      }
      if (tab === 'employees') {
        const empData = await apiGet<EmployeeRecord[]>(`/v1/hr/employees?companyId=${company}`);
        if (request !== generation.current) return;
        setEmployees(empData);
      }
      if (tab === 'accounting') {
        const [accData, entryData] = await Promise.all([
          apiGet<AccountRecord[]>(`/v1/accounting/accounts?companyId=${company}`),
          apiGet<JournalEntryRecord[]>(`/v1/accounting/journal-entries?companyId=${company}`),
        ]);
        if (request !== generation.current) return;
        setAccounts(accData);
        setEntries(entryData);
      }
      setErrorMsg(null);
    } catch (err) {
      if (request !== generation.current) return;
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar módulos de back-office.');
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [tab, companyId]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested && VALID_BACKOFFICE_TABS.some(value => value === requested) && requested !== tab) return;
    setSuccessMsg(null);
    void loadAll();
    return () => { generation.current += 1; };
  }, [loadAll, tab]);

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

  const backofficeMeta = {
    suppliers: {
      title: `Proveedores (${suppliers.length})`,
      subtitle: 'Catálogo de proveedores y reglas predeterminadas de retención ITBIS/ISR.',
    },
    employees: {
      title: `Nómina y empleados (${employees.length})`,
      subtitle: 'Registro de empleados y cálculo base RD (TSS, INFOTEP e ISR).',
    },
    accounting: {
      title: `Contabilidad (${accounts.length} cuentas · ${entries.length} asientos)`,
      subtitle: 'Catálogo de cuentas y libro diario de partida doble.',
    },
  }[tab];

  return (
    <Card title={backofficeMeta.title} subtitle={backofficeMeta.subtitle}>
      <Suspense fallback={null}>
        <QueryTabSync validTabs={VALID_BACKOFFICE_TABS} onSelectTab={setTab} />
      </Suspense>
      <div className="mb-4 flex items-center justify-end gap-2">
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
        <SuppliersPanel
          companyId={companyId || 'default-company'}
          suppliers={suppliers}
          onReload={loadAll}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      ) : null}

      {tab === 'employees' ? (
        <EmployeesPanel
          companyId={companyId || 'default-company'}
          employees={employees}
          onReload={loadAll}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      ) : null}

      {tab === 'accounting' ? (
        <AccountingPanel
          companyId={companyId || 'default-company'}
          accounts={accounts}
          entries={entries}
          onReload={loadAll}
          onError={setErrorMsg}
          onSuccess={setSuccessMsg}
        />
      ) : null}
    </Card>
  );
}
