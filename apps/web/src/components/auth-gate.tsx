'use client';

import { COMPANY_ROLES, hasPermission, type CompanyRole, type Permission } from '@rubro/core-domain';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  authLogin,
  authLogout,
  authMe,
  authRegister,
  getStoredSessionToken,
  setStoredSessionToken,
  type AuthSessionView,
} from '../lib/api';

interface AuthContextValue {
  session: AuthSessionView | null;
  companyId: string;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  companyId: 'default-company',
  logout: async () => undefined,
  refreshSession: async () => undefined,
});

export function useAuthSession() {
  return useContext(AuthContext);
}

export function usePermission(permission: Permission) {
  const { session } = useAuthSession();
  const role = session?.role as CompanyRole;
  if (session?.branchId && !['inventory:write', 'pos:operate'].includes(permission)) return false;
  return COMPANY_ROLES.includes(role) && hasPermission(role, permission);
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSessionView | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    const token = getStoredSessionToken();
    if (!token) {
      setSession(null);
      setChecking(false);
      return;
    }
    try {
      const me = await authMe();
      setSession(me);
    } catch {
      setStoredSessionToken(null);
      setSession(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const handleLogout = useCallback(async () => {
    try {
      await authLogout();
    } catch {
      setErrorMsg('Se cerró la sesión local. No se pudo confirmar el cierre en el servidor.');
    } finally {
      setSession(null);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const active =
        mode === 'register'
          ? await authRegister({ name, email, password })
          : await authLogin({ email, password });
      setSession(active);
      setPassword('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo autenticar. Verifica tus credenciales.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 text-slate-200">
        <div className="flex items-center gap-3 text-sm">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-sm font-bold text-slate-950">
            R
          </span>
          <span>Verificando sesión en Rubro ERP...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-white p-6 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-base font-bold text-white shadow-sm">
              R
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Rubro ERP</h1>
              <p className="text-xs text-slate-500">
                Acceso requerido · República Dominicana (DGII / e-CF)
              </p>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`rounded-md py-1.5 transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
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
              className={`rounded-md py-1.5 transition ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Primer acceso
            </button>
          </div>

          {errorMsg && (
            <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
            {mode === 'register' && (
              <div>
                <label className="block font-medium text-slate-700">Nombre completo</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="María Pérez"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="block font-medium text-slate-700">Correo electrónico</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@miempresa.com.do"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Contraseña</label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting
                ? 'Validando...'
                : mode === 'register'
                  ? 'Registrar propietario'
                  : 'Entrar al ERP'}
            </button>
          </form>

          {mode === 'register' && (
            <p className="mt-4 text-[11px] text-slate-500">
              Registro exclusivo para el primer usuario. Si tu empresa ya está configurada, solicita acceso al administrador. El primer usuario recibe el rol{' '}
              <strong className="text-slate-700">OWNER</strong> (propietario) de la empresa.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        companyId: session.companyId || 'default-company',
        logout: handleLogout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
