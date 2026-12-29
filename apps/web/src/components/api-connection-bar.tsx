'use client';

import { Badge } from '@rubro/ui';
import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL, type ApiHealthResponse, getHealthStatus } from '../lib/api';

export function ApiConnectionBar() {
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getHealthStatus();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'API no disponible');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const dbConnected = Boolean(health?.database?.connected);
  const dbMode = health?.database?.mode ?? 'desconocido';

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="font-semibold text-slate-700">API Rubro:</span>
        <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
          {API_BASE_URL}
        </code>
        {loading ? (
          <Badge tone="info">Verificando conexión...</Badge>
        ) : health ? (
          <>
            <Badge tone="success">En línea v{health.version}</Badge>
            <Badge tone={dbConnected ? 'success' : 'warning'}>
              BD: {dbMode} {dbConnected ? '(conectada)' : '(desconectada)'}
            </Badge>
          </>
        ) : (
          <Badge tone="danger">Sin conexión</Badge>
        )}
        {error ? <span className="text-rose-700">{error}</span> : null}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void checkHealth()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
        >
          Reverificar
        </button>
        <a
          href={`${API_BASE_URL}/docs`}
          target="_blank"
          rel="noreferrer"
          className="rounded-md bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
        >
          Swagger /docs
        </a>
      </div>
    </div>
  );
}
