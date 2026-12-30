'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL, getHealthStatus, type ApiHealthResponse } from '../lib/api';
import { useAuthSession } from './auth-gate';

type IconName =
  | 'home'
  | 'sales'
  | 'ops'
  | 'backoffice'
  | 'fiscal'
  | 'account'
  | 'sim'
  | 'menu'
  | 'close'
  | 'refresh';

function NavIcon({ name, className = 'h-4 w-4 shrink-0' }: { name: IconName; className?: string }) {
  const props = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'home':
      return (
        <svg {...props}>
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    case 'sales':
      return (
        <svg {...props}>
          <path d="M4 6h16v12H4z" />
          <path d="M4 10h16" />
          <path d="M8 14h3" />
        </svg>
      );
    case 'ops':
      return (
        <svg {...props}>
          <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
          <path d="M3.27 6.96L12 12l8.73-5.04" />
          <path d="M12 22V12" />
        </svg>
      );
    case 'backoffice':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'fiscal':
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M9 15l2 2 4-4" />
        </svg>
      );
    case 'account':
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'sim':
      return (
        <svg {...props}>
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <path d="M8 6h8" />
          <path d="M8 10h2M14 10h2M8 14h2M14 14h2M8 18h8" />
        </svg>
      );
    case 'menu':
      return (
        <svg {...props}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      );
    case 'close':
      return (
        <svg {...props}>
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...props}>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      );
  }
}

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: string;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Principal',
    items: [{ href: '/', label: 'Resumen', icon: 'home' }],
  },
  {
    title: 'Operación ERP',
    items: [
      { href: '/pos', label: 'Punto de venta', icon: 'sales' },
      { href: '/productos', label: 'Productos', icon: 'ops' },
      { href: '/ventas', label: 'Ventas y Clientes', icon: 'sales' },
      { href: '/compras', label: 'Compras', icon: 'ops' },
      { href: '/operaciones', label: 'Inventario y Pagos', icon: 'ops' },
      { href: '/backoffice', label: 'Back-Office', icon: 'backoffice' },
      { href: '/fiscal', label: 'Fiscal y DGII', icon: 'fiscal', badge: 'DGII' },
    ],
  },
  {
    title: 'Administración',
    items: [
      { href: '/configuracion', label: 'Empresa y Usuarios', icon: 'account' },
      { href: '/auditoria', label: 'Auditoría', icon: 'fiscal' },
      { href: '/cuenta', label: 'Mi Cuenta', icon: 'account' },
      { href: '/simuladores', label: 'Simuladores', icon: 'sim', badge: 'Demo' },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  '/': 'Resumen Ejecutivo',
  '/pos': 'Punto de venta',
  '/productos': 'Productos y Servicios',
  '/ventas': 'Ventas y Clientes',
  '/compras': 'Compras y Cotejo 3 Vías',
  '/operaciones': 'Inventario, Tesorería y DGII',
  '/backoffice': 'Back-Office y Contabilidad',
  '/fiscal': 'Cumplimiento Fiscal y DGII',
  '/configuracion': 'Configuración de Empresa y Usuarios',
  '/auditoria': 'Bitácora de Auditoría',
  '/cuenta': 'Cuenta y Acceso',
  '/simuladores': 'Simuladores de Cálculo',
};

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { session, logout } = useAuthSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [offline, setOffline] = useState(false);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    try {
      const data = await getHealthStatus();
      setHealth(data);
      setOffline(false);
    } catch {
      setHealth(null);
      setOffline(true);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const currentTitle =
    PAGE_TITLES[pathname] ??
    Object.entries(PAGE_TITLES).find(([k]) => k !== '/' && pathname.startsWith(k))?.[1] ??
    'Rubro ERP';

  const renderNav = (onNavigate?: () => void) => (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.title}>
          <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {group.title}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              if (item.href === '/pos' && !['OWNER', 'ADMIN', 'CASHIER'].includes(session?.role ?? '')) return null;
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                      active
                        ? 'bg-emerald-500/15 font-semibold text-emerald-300 ring-1 ring-emerald-500/30'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <NavIcon name={item.icon} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          active
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar fijo en escritorio */}
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 text-slate-100 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-sm font-bold text-slate-950 shadow-sm">
              R
            </span>
            <div>
              <div className="text-sm font-bold leading-tight text-white">Rubro ERP</div>
              <div className="text-[10px] text-slate-400">República Dominicana</div>
            </div>
          </Link>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            v0.1
          </span>
        </div>
        {renderNav()}
        <div className="border-t border-slate-800 p-3 text-[11px] text-slate-400">
          {session && (
            <div className="mb-2.5 rounded-lg bg-slate-800/80 p-2">
              <div className="truncate font-semibold text-white">{session.user.name}</div>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                  {session.role}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="text-[10px] font-medium text-rose-300 hover:text-rose-200"
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span>Moneda: DOP (RD$)</span>
            <a
              href={`${API_BASE_URL}/docs`}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:text-emerald-300"
            >
              API Docs
            </a>
          </div>
          <div className="mt-1 text-[10px] text-slate-500">America/Santo_Domingo</div>
        </div>
      </aside>

      {/* Drawer móvil */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-slate-900 text-slate-100 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500 text-xs font-bold text-slate-950">
                  R
                </span>
                <span className="text-sm font-bold text-white">Rubro ERP</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                aria-label="Cerrar menú"
              >
                <NavIcon name="close" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir menú"
            >
              <NavIcon name="menu" />
            </button>
            <span className="truncate text-sm font-semibold text-slate-800">{currentTitle}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void checkHealth()}
              title={`API: ${API_BASE_URL}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                checking
                  ? 'border-slate-200 bg-slate-50 text-slate-500'
                  : offline
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  checking
                    ? 'bg-slate-400'
                    : offline
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
              />
              <span className="hidden sm:inline">
                {checking
                  ? 'Verificando...'
                  : offline
                    ? 'Sin conexión API'
                    : health?.database.connected
                      ? 'En línea · PostgreSQL'
                      : 'En línea · Memoria'}
              </span>
              <NavIcon name="refresh" className="h-3 w-3 opacity-70" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
