'use client';

import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '../lib/api';

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  actorUserId?: string | null;
  createdAt: string;
}

function actionTone(action: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  const upper = action.toUpperCase();
  if (upper.includes('VOID') || upper.includes('DELETE') || upper.includes('CANCEL')) {
    return 'danger';
  }
  if (upper.includes('RETURN') || upper.includes('ADJUST') || upper.includes('DISCOUNT')) {
    return 'warning';
  }
  if (upper.includes('CREATE') || upper.includes('REGISTER') || upper.includes('OPEN')) {
    return 'success';
  }
  if (upper.includes('UPDATE') || upper.includes('TRANSMIT') || upper.includes('LOGIN')) {
    return 'info';
  }
  return 'neutral';
}

export function AuditLogPanel() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<AuditLogRow[]>('/v1/identity/audit-logs');
      setLogs(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar la bitácora.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const entityTypes = useMemo(() => {
    const set = new Set<string>();
    for (const row of logs) {
      if (row.entityType) set.add(row.entityType);
    }
    return Array.from(set).sort();
  }, [logs]);

  const distinctActions = useMemo(() => new Set(logs.map((r) => r.action)).size, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((row) => {
      if (entityFilter !== 'ALL' && row.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        row.action.toLowerCase().includes(q) ||
        row.entityType.toLowerCase().includes(q) ||
        (row.entityId ?? '').toLowerCase().includes(q) ||
        (row.actorUserId ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, entityFilter]);

  return (
    <Card
      title="Bitácora de auditoría"
      subtitle="Registro histórico de acciones críticas y cambios administrativos dentro de la empresa."
    >
      <div className="space-y-4">
        {/* KPIs */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Total de eventos</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900">
              {logs.length.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Acciones distintas</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900">{distinctActions}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Entidades auditadas</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900">{entityTypes.length}</div>
          </div>
        </div>

        {/* Barra de filtros */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar acción, entidad o ID..."
              className="w-56 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="ALL">Todas las entidades</option>
              {entityTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {loading ? 'Cargando...' : 'Refrescar'}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {errorMsg}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Fecha y hora</th>
                <th className="px-3 py-2.5 font-semibold">Acción</th>
                <th className="px-3 py-2.5 font-semibold">Entidad</th>
                <th className="px-3 py-2.5 font-semibold">ID de registro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                    {loading
                      ? 'Cargando bitácora...'
                      : logs.length === 0
                        ? 'No hay eventos registrados todavía.'
                        : 'Ningún evento coincide con los filtros actuales.'}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                      {new Date(row.createdAt).toLocaleString('es-DO')}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={actionTone(row.action)}>{row.action}</Badge>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{row.entityType}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                      {row.entityId ?? '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
