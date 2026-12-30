'use client';

import { Badge, Card } from '@rubro/ui';
import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../lib/api';

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  actorUserId?: string | null;
  createdAt: string;
}

export function AuditLogPanel() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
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

  return (
    <Card
      title="Bitácora de Auditoría"
      subtitle="Registro histórico de acciones críticas dentro de la empresa."
    >
      <div className="mb-3 flex items-center justify-between text-xs">
        <Badge tone="info">{logs.length} eventos</Badge>
        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
        >
          {loading ? 'Cargando...' : 'Refrescar'}
        </button>
      </div>

      {errorMsg && (
        <div className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}

      <div className="overflow-x-auto rounded border border-slate-200 text-xs">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Acción</th>
              <th className="px-3 py-2">Entidad</th>
              <th className="px-3 py-2">ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                  No hay eventos registrados todavía.
                </td>
              </tr>
            ) : (
              logs.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {new Date(row.createdAt).toLocaleString('es-DO')}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-800">{row.action}</td>
                  <td className="px-3 py-2">{row.entityType}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                    {row.entityId ?? '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
