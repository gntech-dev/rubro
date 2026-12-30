'use client';

import { Badge } from '@rubro/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { ApiConnectionBar } from './api-connection-bar';

interface NavItem {
  href: string;
  label: string;
  description: string;
  badge?: string;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Principal',
    items: [
      { href: '/', label: 'Resumen', description: 'Estado general y accesos rápidos' },
      { href: '/cuenta', label: 'Cuenta y Acceso', description: 'Sesión, registro y roles' },
    ],
  },
  {
    title: 'Operación ERP',
    items: [
      { href: '/ventas', label: 'Ventas y Clientes', description: 'Clientes, catálogo y facturación' },
      {
        href: '/operaciones',
        label: 'Inventario y Pagos',
        description: 'Almacenes, Kárdex, bancos y 606-609',
      },
      {
        href: '/backoffice',
        label: 'Back-Office',
        description: 'Proveedores, empleados y contabilidad',
      },
      {
        href: '/fiscal',
        label: 'Fiscal y DGII',
        description: 'Rangos NCF/e-CF y padrón RNC',
        badge: 'DGII',
      },
    ],
  },
  {
    title: 'Herramientas',
    items: [
      {
        href: '/simuladores',
        label: 'Simuladores (Demo)',
        description: 'Calculadoras fiscales y laborales',
        badge: 'Local',
      },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNav = (onNavigate?: () => void) => (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.title}>
          <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {group.title}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors ${
                      active
                        ? 'bg-emerald-50 font-semibold text-emerald-800 ring-1 ring-emerald-200'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          active
                            ? 'bg-emerald-200/70 text-emerald-900'
                            : 'bg-slate-200 text-slate-600'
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
      {/* Sidebar desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
              R
            </span>
            <div>
              <div className="text-sm font-bold leading-tight text-slate-900">Rubro ERP</div>
              <div className="text-[10px] text-slate-500">República Dominicana</div>
            </div>
          </Link>
          <Badge tone="success">v0.1</Badge>
        </div>
        {renderNav()}
        <div className="border-t border-slate-200 p-3 text-[10px] text-slate-500">
          <div>Moneda base: DOP (RD$)</div>
          <div>America/Santo_Domingo</div>
        </div>
      </aside>

      {/* Drawer móvil */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="text-sm font-bold text-slate-900">Rubro ERP</div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700"
              >
                Cerrar
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 lg:hidden"
            >
              Menú
            </button>
            <span className="text-xs font-medium text-slate-500">
              Sistema modular open-source · DGII / e-CF / TSS
            </span>
          </div>
          <Link
            href="/cuenta"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cuenta
          </Link>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <ApiConnectionBar />
          <div className="mt-4">{children}</div>
        </main>
      </div>
    </div>
  );
}
