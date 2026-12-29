'use client';

import { Badge } from '@rubro/ui';
import { useEffect, useState } from 'react';
import {
  type AuthSessionView,
  authLogin,
  authLogout,
  authMe,
  authRegister,
  getStoredSessionToken,
  setStoredSessionToken,
} from '../lib/api';

export function AuthPanel() {
  const [session, setSession] = useState<AuthSessionView | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const token = getStoredSessionToken();
    if (!token) return;
    void authMe()
      .then((s) => setSession(s))
      .catch(() => setStoredSessionToken(null));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const next =
        mode === 'register'
          ? await authRegister({ name, email, password })
          : await authLogin({ email, password });
      setSession(next);
      setExpanded(false);
      setPassword('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setErrorMsg(null);
    await authLogout();
    setSession(null);
  };

  if (session) {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">Sesión activa</Badge>
          <span className="font-semibold text-slate-900">{session.user.name}</span>
          <span className="text-slate-600">({session.user.email})</span>
          <Badge tone="neutral">{session.role}</Badge>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
        >
          Cerrar sesión
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge tone="info">Cuenta / Auth</Badge>
          <span className="text-slate-600">
            Inicia sesión o registra tu usuario administrador (contraseñas cifradas con{' '}
            <code>scrypt</code> y sesiones persistidas en PostgreSQL).
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setExpanded((v) => !v);
            setErrorMsg(null);
          }}
          className="rounded-md bg-slate-900 px-3 py-1 font-semibold text-white hover:bg-slate-800"
        >
          {expanded ? 'Ocultar' : 'Iniciar sesión / Registrarse'}
        </button>
      </div>

      {expanded ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="sm:col-span-2 lg:col-span-4 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`rounded-md px-3 py-1 font-semibold ${
                mode === 'login' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`rounded-md px-3 py-1 font-semibold ${
                mode === 'register' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          {mode === 'register' ? (
            <div>
              <label className="block font-medium text-slate-700">Nombre completo *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Administrador Rubro"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
          ) : null}

          <div>
            <label className="block font-medium text-slate-700">Correo electrónico *</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@tuempresa.com.do"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700">
              Contraseña * {mode === 'register' ? '(mín. 8)' : ''}
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              {submitting
                ? 'Procesando...'
                : mode === 'register'
                  ? 'Registrar y entrar'
                  : 'Entrar'}
            </button>
          </div>

          {errorMsg ? (
            <div className="sm:col-span-2 lg:col-span-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              {errorMsg}
            </div>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
