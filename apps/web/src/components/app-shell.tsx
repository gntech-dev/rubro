'use client';

import { COMPANY_ROLES, hasPermission, type CompanyRole, type Permission } from '@rubro/core-domain';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL, getHealthStatus, type ApiHealthResponse } from '../lib/api';
import { useAuthSession } from './auth-gate';

type IconName =
  | 'home'
  | 'sales'
  | 'pos'
  | 'users'
  | 'ops'
  | 'warehouse'
  | 'cart'
  | 'wallet'
  | 'book'
  | 'backoffice'
  | 'fiscal'
  | 'shield'
  | 'settings'
  | 'building'
  | 'key'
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
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8M8 17h5" />
        </svg>
      );
    case 'pos':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M7 20h10M9 16v4M15 16v4" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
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
    case 'warehouse':
      return (
        <svg {...props}>
          <path d="M3 21V9l9-5 9 5v12" />
          <path d="M7 21v-7h10v7" />
          <path d="M7 17h10" />
        </svg>
      );
    case 'cart':
      return (
        <svg {...props}>
          <circle cx="9" cy="20" r="1.5" />
          <circle cx="17" cy="20" r="1.5" />
          <path d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6" />
        </svg>
      );
    case 'wallet':
      return (
        <svg {...props}>
          <path d="M20 7H5a2 2 0 0 1 0-4h13" />
          <path d="M3 5v14a2 2 0 0 0 2 2h15V7H5" />
          <path d="M16 13h2" />
        </svg>
      );
    case 'book':
      return (
        <svg {...props}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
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
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'building':
      return (
        <svg {...props}>
          <rect x="4" y="3" width="16" height="18" rx="1" />
          <path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h6v6H9z" />
        </svg>
      );
    case 'key':
      return (
        <svg {...props}>
          <circle cx="8" cy="15" r="4" />
          <path d="M11 12l9-9M16 7l3 3" />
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
  pathname: string;
  tab?: string;
  defaultTab?: boolean;
  label: string;
  icon: IconName;
  badge?: string;
  permission?: Permission;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Principal',
    items: [{ href: '/', pathname: '/', label: 'Resumen', icon: 'home' }],
  },
  {
    title: 'Ventas',
    items: [
      {
        href: '/pos',
        permission: 'pos:operate',
        pathname: '/pos',
        label: 'Punto de venta',
        icon: 'pos',
      },
      {
        href: '/ventas?tab=invoices',
        permission: 'sales:read',
        pathname: '/ventas',
        tab: 'invoices',
        label: 'Facturación',
        icon: 'sales',
      },
      {
        href: '/ventas?tab=customers',
        permission: 'customers:read',
        pathname: '/ventas',
        tab: 'customers',
        defaultTab: true,
        label: 'Clientes',
        icon: 'users',
      },
    ],
  },
  {
    title: 'Inventario',
    items: [
      {
        href: '/productos',
        permission: 'inventory:read',
        pathname: '/productos',
        label: 'Productos y servicios',
        icon: 'ops',
      },
      {
        href: '/operaciones?tab=inventory',
        permission: 'inventory:read',
        pathname: '/operaciones',
        tab: 'inventory',
        defaultTab: true,
        label: 'Existencias y almacenes',
        icon: 'warehouse',
      },
    ],
  },
  {
    title: 'Compras',
    items: [
      {
        href: '/backoffice?tab=suppliers',
        permission: 'suppliers:read',
        pathname: '/backoffice',
        tab: 'suppliers',
        defaultTab: true,
        label: 'Proveedores',
        icon: 'backoffice',
      },
      {
        href: '/compras?tab=orders',
        permission: 'purchasing:read',
        pathname: '/compras',
        tab: 'orders',
        defaultTab: true,
        label: 'Órdenes de compra',
        icon: 'cart',
      },
      {
        href: '/compras?tab=bills',
        permission: 'purchasing:read',
        pathname: '/compras',
        tab: 'bills',
        label: 'Facturas de proveedores',
        icon: 'sales',
      },
    ],
  },
  {
    title: 'Finanzas',
    items: [
      {
        href: '/operaciones?tab=payments',
        permission: 'payments:read',
        pathname: '/operaciones',
        tab: 'payments',
        label: 'Tesorería y pagos',
        icon: 'wallet',
      },
      {
        href: '/backoffice?tab=accounting',
        permission: 'accounting:read',
        pathname: '/backoffice',
        tab: 'accounting',
        label: 'Contabilidad',
        icon: 'book',
      },
      {
        href: '/backoffice?tab=employees',
        permission: 'hr:read',
        pathname: '/backoffice',
        tab: 'employees',
        label: 'Nómina y empleados',
        icon: 'users',
      },
    ],
  },
  {
    title: 'Fiscal y DGII',
    items: [
      {
        href: '/fiscal',
        permission: 'fiscal:read',
        pathname: '/fiscal',
        label: 'Secuencias y padrón RNC',
        icon: 'fiscal',
        badge: 'DGII',
      },
      {
        href: '/operaciones?tab=dgii',
        permission: 'fiscal:read',
        pathname: '/operaciones',
        tab: 'dgii',
        label: 'Reportes 606–609',
        icon: 'shield',
      },
    ],
  },
  {
    title: 'Configuración',
    items: [
      {
        href: '/configuracion?tab=company',
        permission: 'company:manage',
        pathname: '/configuracion',
        tab: 'company',
        defaultTab: true,
        label: 'Datos de la empresa',
        icon: 'settings',
      },
      {
        href: '/configuracion?tab=branches',
        permission: 'company:manage',
        pathname: '/configuracion',
        tab: 'branches',
        label: 'Sucursales',
        icon: 'building',
      },
      {
        href: '/configuracion?tab=members',
        permission: 'users:manage',
        pathname: '/configuracion',
        tab: 'members',
        label: 'Usuarios y permisos',
        icon: 'users',
      },
      {
        href: '/configuracion?tab=certificates',
        permission: 'fiscal:configure',
        pathname: '/configuracion',
        tab: 'certificates',
        label: 'Certificado digital e-CF',
        icon: 'key',
      },
      {
        href: '/auditoria',
        permission: 'audit:read',
        pathname: '/auditoria',
        label: 'Auditoría',
        icon: 'shield',
      },
      {
        href: '/cuenta',
        pathname: '/cuenta',
        label: 'Mi cuenta',
        icon: 'account',
      },
      {
        href: '/simuladores',
        pathname: '/simuladores',
        label: 'Simuladores',
        icon: 'sim',
        badge: 'Demo',
      },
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
  '/backoffice': 'Proveedores, Nómina y Contabilidad',
  '/fiscal': 'Secuencias Fiscales y Padrón RNC',
  '/configuracion': 'Configuración de Empresa y Usuarios',
  '/auditoria': 'Bitácora de Auditoría',
  '/cuenta': 'Cuenta y Acceso',
  '/simuladores': 'Simuladores de Cálculo',
};

function isNavItemActive(item: NavItem, pathname: string, currentTab: string | null): boolean {
  if (item.pathname === '/') {
    return pathname === '/';
  }
  if (!pathname.startsWith(item.pathname)) {
    return false;
  }
  if (!item.tab) {
    return true;
  }
  if (currentTab && NAV_GROUPS.some(group => group.items.some(candidate =>
    candidate.pathname === pathname && candidate.tab === currentTab))) {
    return currentTab === item.tab;
  }
  return Boolean(item.defaultTab);
}

function useVisibleMenu() {
  const { session } = useAuthSession();
  const role = session?.role as CompanyRole;
  return NAV_GROUPS.map(group => ({
    ...group,
    items: group.items.filter(item => {
      if (!item.permission) return true;
      if (session?.branchId && !['/pos', '/productos', '/operaciones?tab=inventory', '/ventas?tab=customers'].includes(item.href)) return false;
      return COMPANY_ROLES.includes(role) && hasPermission(role, item.permission);
    }),
  })).filter(group => group.items.length);
}

function AuthorizedPage({ children }: { children: ReactNode }) {
  const path = usePathname();
  const tab = useSearchParams().get('tab');
  const groups = useVisibleMenu();
  const { session } = useAuthSession();
  if (path === '/' && !['OWNER', 'ADMIN'].includes(session?.role ?? '')) {
    return <section>
      <h1 className="text-xl font-bold">Hola, {session?.user.name}</h1>
      <p className="my-3 text-sm text-slate-600">Accesos disponibles para tu rol{session?.branchId ? ' y sucursal' : ''}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.flatMap(group => group.items.filter(item => item.href !== '/').map(item =>
          <Link key={item.href} href={item.href} className="rounded-xl border bg-white p-4 hover:border-emerald-500">
            <span className="block text-xs text-slate-500">{group.title}</span>
            <strong className="text-sm">{item.label}</strong>
          </Link>))}
      </div>
    </section>;
  }
  if (!groups.some(group => group.items.some(item => isNavItemActive(item, path, tab)))) {
    return <p role="alert">Tu rol o sucursal no tiene acceso a esta pantalla. <Link className="underline" href="/">Volver al resumen</Link></p>;
  }
  return children;
}

function SidebarNav({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get('tab');
  const groups = useVisibleMenu();

  return (
    <nav aria-label="Menú principal" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
      {groups.map((group) => (
        <div key={group.title}>
          <div className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {group.title}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isNavItemActive(item, pathname, currentTab);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                    className={`flex min-h-11 items-center justify-between rounded-lg px-2.5 py-1.5 lg:min-h-0 text-[13px] transition-colors ${
                      active
                        ? 'bg-emerald-500/15 font-semibold text-emerald-300 ring-1 ring-emerald-500/30'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <NavIcon name={item.icon} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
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
}

function HeaderTitle({ fallback }: { fallback: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get('tab');

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(item, pathname, currentTab)) {
        return (
          <span className="truncate text-sm font-semibold text-slate-800">
            {group.title === 'Principal' ? item.label : `${group.title} · ${item.label}`}
          </span>
        );
      }
    }
  }

  return <span className="truncate text-sm font-semibold text-slate-800">{fallback}</span>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { session, logout } = useAuthSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = drawer.current;
    if (!mobileOpen || !dialog) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      document.body.style.overflow = previous;
      dialog.close();
    };
  }, [mobileOpen]);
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
    <Suspense fallback={<nav className="flex-1" />}>
      <SidebarNav onNavigate={onNavigate} />
    </Suspense>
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
      <dialog ref={drawer} id="mobile-menu" aria-label="Navegación"
        className="fixed inset-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-slate-900 p-0 backdrop:bg-slate-950/60"
        onCancel={() => setMobileOpen(false)}
        onClick={e => { if (e.target === e.currentTarget && e.clientX >= e.currentTarget.offsetWidth) setMobileOpen(false); }}>
          <aside className="relative flex h-full w-full flex-col bg-slate-900 text-slate-100 shadow-2xl">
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
      </dialog>

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir menú" aria-controls="mobile-menu" aria-expanded={mobileOpen}
            >
              <NavIcon name="menu" />
            </button>
            <Suspense fallback={<span className="truncate text-sm font-semibold text-slate-800">{currentTitle}</span>}>
              <HeaderTitle fallback={currentTitle} />
            </Suspense>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void checkHealth()}
              aria-label="Comprobar conexión con la API"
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
          <Suspense fallback={null}><AuthorizedPage>{children}</AuthorizedPage></Suspense>
        </main>
      </div>
    </div>
  );
}
