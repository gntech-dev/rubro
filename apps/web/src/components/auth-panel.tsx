'use client';

import { Badge } from '@rubro/ui';
import { useAuthSession } from './auth-gate';

export function AuthPanel() {
  const { session, logout } = useAuthSession();
  if (session) {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">Sesión activa</Badge>
          <span className="font-semibold text-slate-900">{session.user.name}</span>
          <span className="break-all text-slate-600">({session.user.email})</span>
          <Badge tone="neutral">{session.role}</Badge>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
        >
          Cerrar sesión
        </button>
      </div>
    );
  }
  return null;
}
