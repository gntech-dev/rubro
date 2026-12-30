'use client';

import { usePermission } from './auth-gate';

import { Badge } from '@rubro/ui';
import { useMemo, useState } from 'react';
import { apiPost } from '../lib/api';

export interface EmployeeListRow {
  id: string;
  firstName: string;
  lastName: string;
  cedula: string;
  position: string;
  monthlySalaryDop: string;
  payFrequency: 'MONTHLY' | 'BIWEEKLY';
}

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rd = (value: string | number) => `RD$${fmtMoney.format(Number(value || 0))}`;

export function EmployeesPanel({
  companyId,
  employees,
  onReload,
  onError,
  onSuccess,
}: {
  companyId: string;
  employees: EmployeeListRow[];
  onReload: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}) {
  const canWrite = usePermission('hr:write');
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [freqFilter, setFreqFilter] = useState<'ALL' | 'BIWEEKLY' | 'MONTHLY'>('ALL');
  const [submitting, setSubmitting] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [cedula, setCedula] = useState('');
  const [position, setPosition] = useState('');
  const [salary, setSalary] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [frequency, setFrequency] = useState<'MONTHLY' | 'BIWEEKLY'>('BIWEEKLY');

  const stats = useMemo(() => {
    let monthlyPayroll = 0;
    let biweekly = 0;
    let monthly = 0;
    for (const e of employees) {
      monthlyPayroll += Number(e.monthlySalaryDop || 0);
      if (e.payFrequency === 'BIWEEKLY') biweekly += 1;
      else monthly += 1;
    }
    return { total: employees.length, monthlyPayroll, biweekly, monthly };
  }, [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (freqFilter !== 'ALL' && e.payFrequency !== freqFilter) return false;
      if (!q) return true;
      return [e.firstName, e.lastName, e.cedula, e.position].join(' ').toLowerCase().includes(q);
    });
  }, [employees, search, freqFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onSuccess(null);
    setSubmitting(true);
    try {
      const created = await apiPost<EmployeeListRow>('/v1/hr/employees', {
        companyId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        cedula: cedula.trim(),
        position: position.trim(),
        hireDate,
        monthlySalaryDop: salary,
        payFrequency: frequency,
      });
      setSalary('');
      setHireDate('');
      setFirstName('');
      setLastName('');
      setCedula('');
      setPosition('');
      setShowForm(false);
      onSuccess(`Empleado "${created.firstName} ${created.lastName}" registrado.`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el empleado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total empleados</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">{stats.total}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Activos en nómina</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Nómina mensual base</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700">
            {rd(stats.monthlyPayroll)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">Antes de TSS / ISR</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Pago quincenal</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-800">{stats.biweekly}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Días 15 y 30</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Pago mensual</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-sky-700">{stats.monthly}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">Corte mensual</div>
        </div>
      </div>

      {/* Filtros y acción */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nombre, cédula o cargo…"
            className="w-60 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={freqFilter}
            onChange={(e) => setFreqFilter(e.target.value as typeof freqFilter)}
            aria-label="Filtrar por frecuencia"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Todas las frecuencias</option>
            <option value="BIWEEKLY">Quincenal</option>
            <option value="MONTHLY">Mensual</option>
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
          {showForm ? 'Cerrar formulario' : '+ Nuevo empleado'}
        </button>
      </div>

      {/* Formulario desplegable */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs"
        >
          <h3 className="border-b border-emerald-200/70 pb-2 text-sm font-bold text-slate-900">
            Registrar empleado
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="font-medium text-slate-700">Nombre *</span>
              <input
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Juan"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Apellido *</span>
              <input
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Pérez"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Cédula JCE (11 dígitos) *</span>
              <input
                required
                value={cedula}
                onChange={(e) => setCedula(e.target.value)}
                placeholder="001-0000000-1"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Cargo *</span>
              <input
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Contador"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Fecha de ingreso *</span>
              <input required type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)}
                className="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5" />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Salario mensual (DOP) *</span>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Frecuencia</span>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as 'MONTHLY' | 'BIWEEKLY')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="BIWEEKLY">Quincenal</option>
                <option value="MONTHLY">Mensual</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Guardando…' : 'Guardar empleado'}
            </button>
          </div>
        </form>
      )}

      {/* Tabla */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Empleado</th>
              <th className="px-3 py-2.5 font-semibold">Cédula</th>
              <th className="px-3 py-2.5 font-semibold">Cargo</th>
              <th className="px-3 py-2.5 font-semibold">Frecuencia</th>
              <th className="px-3 py-2.5 text-right font-semibold">Salario mensual</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  {employees.length === 0
                    ? 'Aún no hay empleados registrados. Usa "+ Nuevo empleado" para agregar el primero.'
                    : 'No hay empleados que coincidan con el filtro.'}
                </td>
              </tr>
            ) : (
              filtered.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-semibold text-slate-900">
                    {e.firstName} {e.lastName}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">{e.cedula}</td>
                  <td className="px-3 py-2.5">{e.position}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={e.payFrequency === 'BIWEEKLY' ? 'info' : 'neutral'}>
                      {e.payFrequency === 'BIWEEKLY' ? 'Quincenal' : 'Mensual'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                    {rd(e.monthlySalaryDop)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
