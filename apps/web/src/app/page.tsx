import { Badge, Card } from '@rubro/ui';
import { EcfInvoicePreview } from '../components/ecf-invoice-preview';
import { FiscalSequenceManager } from '../components/fiscal-sequence-manager';
import { KardexAndMatchPreview } from '../components/kardex-and-match-preview';
import { PayrollAndBenefitsPreview } from '../components/payroll-and-benefits-preview';
import { PosAndAccountingPreview } from '../components/pos-and-accounting-preview';
import { RdCompliancePlayground } from '../components/rd-compliance-playground';
import { TreasuryAndDgiiPreview } from '../components/treasury-and-dgii-preview';

const MODULES = [
  { key: 'identity', name: 'Identidad y Multi-Empresa', status: 'Fase 0 Activa' },
  { key: 'fiscal-compliance', name: 'Cumplimiento DGII (e-CF / 606-609)', status: 'Fase 3 Activa' },
  { key: 'customers', name: 'Clientes (RNC / Cédula)', status: 'Fase 1 Activa' },
  { key: 'sales', name: 'Ventas, Cotizaciones y e-CF', status: 'Fase 1 Activa' },
  { key: 'inventory', name: 'Inventarios y Kárdex Inmutable', status: 'Fase 2 Activa' },
  { key: 'suppliers', name: 'Proveedores y Retenciones', status: 'Fase 2 Activa' },
  { key: 'purchasing', name: 'Órdenes de Compra y Cotejo 3 Vías', status: 'Fase 2 Activa' },
  { key: 'hr-payroll', name: 'Empleados y Nómina TSS / ISR', status: 'Fase 4 Activa' },
  { key: 'payments', name: 'Pagos, CxC/CxP y Bancos', status: 'Fase 3 Activa' },
  { key: 'accounting-lite', name: 'Contabilidad Automática RD', status: 'Fase 5 Activa' },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Rubro ERP</h1>
            <Badge tone="success">Open Source · República Dominicana</Badge>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Sistema modular para pequeñas empresas dominicanas: facturación electrónica e-CF (Ley
            32-23), inventarios con Kárdex exacto, órdenes de compra, pagos, clientes y nómina TSS.
          </p>
        </div>
        <div className="text-xs text-slate-500 sm:text-right">
          <div>Moneda base: DOP (RD$)</div>
          <div>Zona horaria: America/Santo_Domingo</div>
        </div>
      </header>

      <section className="mb-8 space-y-6">
        <RdCompliancePlayground />
        <FiscalSequenceManager />
        <EcfInvoicePreview />
        <KardexAndMatchPreview />
        <TreasuryAndDgiiPreview />
        <PayrollAndBenefitsPreview />
        <PosAndAccountingPreview />
      </section>

      <section>
        <Card
          title="Mapa de los 10 Módulos del Monolito Modular"
          subtitle="Arquitectura unificada sobre NestJS + Fastify, PostgreSQL (Drizzle ORM), Redis/BullMQ y Next.js."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {MODULES.map((mod) => (
              <div
                key={mod.key}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div className="font-mono text-[11px] text-slate-400">{mod.key}</div>
                <div className="mt-1 font-semibold text-slate-800">{mod.name}</div>
                <div className="mt-2">
                  <Badge tone={mod.status.includes('Activa') ? 'success' : 'info'}>
                    {mod.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </main>
  );
}
