import { Badge, Card } from '@rubro/ui';
import Link from 'next/link';

const QUICK_LINKS = [
  {
    href: '/ventas',
    title: 'Ventas y Clientes',
    desc: 'Clientes con búsqueda DGII, catálogo, cotizaciones y facturación NCF / e-CF.',
    badge: 'Web en vivo',
  },
  {
    href: '/fiscal',
    title: 'Fiscal y DGII',
    desc: 'Rangos manuales Serie B y e-CF, y padrón diario de contribuyentes (TXT/CSV).',
    badge: 'Web en vivo',
  },
  {
    href: '/operaciones',
    title: 'Inventario y Pagos',
    desc: 'Almacenes, existencias, Kárdex inmutable, tesorería/pagos y formatos 606–609.',
    badge: 'Web en vivo',
  },
  {
    href: '/backoffice',
    title: 'Back-Office',
    desc: 'Proveedores, empleados, nómina RD (TSS/INFOTEP/ISR) y contabilidad.',
    badge: 'Web en vivo',
  },
  {
    href: '/cuenta',
    title: 'Cuenta y Acceso',
    desc: 'Inicio de sesión, registro y roles RBAC persistidos en PostgreSQL.',
    badge: 'Web en vivo',
  },
  {
    href: '/simuladores',
    title: 'Simuladores (Demo)',
    desc: 'Calculadoras locales para validar RNC, XML e-CF, nómina TSS y POS.',
    badge: 'Local',
  },
] as const;

const MODULES = [
  { key: 'identity', name: 'Identidad y Multi-Empresa', status: 'Web en vivo', href: '/cuenta' },
  {
    key: 'fiscal-compliance',
    name: 'Cumplimiento DGII (e-CF / 606-609)',
    status: 'Web en vivo',
    href: '/fiscal',
  },
  { key: 'customers', name: 'Clientes (RNC / Cédula)', status: 'Web en vivo', href: '/ventas' },
  { key: 'sales', name: 'Ventas, Cotizaciones y e-CF', status: 'Web en vivo', href: '/ventas' },
  {
    key: 'inventory',
    name: 'Inventarios y Kárdex Inmutable',
    status: 'Web en vivo',
    href: '/operaciones',
  },
  {
    key: 'suppliers',
    name: 'Proveedores y Retenciones',
    status: 'Web en vivo',
    href: '/backoffice',
  },
  {
    key: 'purchasing',
    name: 'Órdenes de Compra y Cotejo 3 Vías',
    status: 'API Activa',
    href: '/simuladores',
  },
  {
    key: 'hr-payroll',
    name: 'Empleados y Nómina TSS / ISR',
    status: 'Web en vivo',
    href: '/backoffice',
  },
  {
    key: 'payments',
    name: 'Pagos, CxC/CxP y Bancos',
    status: 'Web en vivo',
    href: '/operaciones',
  },
  {
    key: 'accounting-lite',
    name: 'Contabilidad Automática RD',
    status: 'Web en vivo',
    href: '/backoffice',
  },
] as const;

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Resumen</h1>
        <p className="mt-1 text-xs text-slate-600">
          Selecciona un módulo desde el menú lateral o usa los accesos rápidos para operar Rubro
          ERP.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {QUICK_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                {item.title}
              </div>
              <Badge tone={item.badge === 'Web en vivo' ? 'success' : 'info'}>{item.badge}</Badge>
            </div>
            <p className="mt-2 text-xs text-slate-600">{item.desc}</p>
          </Link>
        ))}
      </section>

      <Card
        title="Mapa de los 10 Módulos del Monolito Modular"
        subtitle="Arquitectura unificada sobre NestJS + Fastify, PostgreSQL (Drizzle ORM), Redis/BullMQ y Next.js."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {MODULES.map((mod) => (
            <Link
              key={mod.key}
              href={mod.href}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs transition hover:border-emerald-300 hover:bg-emerald-50/40"
            >
              <div className="font-mono text-[11px] text-slate-400">{mod.key}</div>
              <div className="mt-1 font-semibold text-slate-800">{mod.name}</div>
              <div className="mt-2">
                <Badge tone={mod.status === 'Web en vivo' ? 'success' : 'info'}>
                  {mod.status}
                </Badge>
              </div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
