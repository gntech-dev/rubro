import { Badge, Card } from '@rubro/ui';
import { ApiConnectionBar } from '../components/api-connection-bar';
import { AuthPanel } from '../components/auth-panel';
import { DgiiRncRegistryPanel } from '../components/dgii-rnc-registry-panel';
import { EcfInvoicePreview } from '../components/ecf-invoice-preview';
import { ErpBackofficeWorkspace } from '../components/erp-backoffice-workspace';
import { ErpCoreWorkspace } from '../components/erp-core-workspace';
import { ErpOperationsWorkspace } from '../components/erp-operations-workspace';
import { FiscalSequenceManager } from '../components/fiscal-sequence-manager';
import { KardexAndMatchPreview } from '../components/kardex-and-match-preview';
import { PayrollAndBenefitsPreview } from '../components/payroll-and-benefits-preview';
import { PosAndAccountingPreview } from '../components/pos-and-accounting-preview';
import { RdCompliancePlayground } from '../components/rd-compliance-playground';
import { TreasuryAndDgiiPreview } from '../components/treasury-and-dgii-preview';

const MODULES = [
  { key: 'identity', name: 'Identidad y Multi-Empresa', status: 'Web en vivo' },
  { key: 'fiscal-compliance', name: 'Cumplimiento DGII (e-CF / 606-609)', status: 'Web en vivo' },
  { key: 'customers', name: 'Clientes (RNC / Cédula)', status: 'Web en vivo' },
  { key: 'sales', name: 'Ventas, Cotizaciones y e-CF', status: 'Web en vivo' },
  { key: 'inventory', name: 'Inventarios y Kárdex Inmutable', status: 'Web en vivo' },
  { key: 'suppliers', name: 'Proveedores y Retenciones', status: 'Web en vivo' },
  { key: 'purchasing', name: 'Órdenes de Compra y Cotejo 3 Vías', status: 'API Activa' },
  { key: 'hr-payroll', name: 'Empleados y Nómina TSS / ISR', status: 'Web en vivo' },
  { key: 'payments', name: 'Pagos, CxC/CxP y Bancos', status: 'Web en vivo' },
  { key: 'accounting-lite', name: 'Contabilidad Automática RD', status: 'Web en vivo' },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Rubro ERP</h1>
            <Badge tone="success">Open Source · República Dominicana</Badge>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Sistema modular para pequeñas empresas dominicanas: NCF Serie B (gracia DGII) y
            facturación electrónica e-CF (Ley 32-23), clientes, catálogo, inventarios con Kárdex,
            compras, pagos y nómina TSS.
          </p>
        </div>
        <div className="text-xs text-slate-500 sm:text-right">
          <div>Moneda base: DOP (RD$)</div>
          <div>Zona horaria: America/Santo_Domingo</div>
        </div>
      </header>

      <ApiConnectionBar />
      <AuthPanel />

      <section className="mb-10 space-y-6">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900">Operación ERP en vivo</h2>
          <Badge tone="success">Conectado a API</Badge>
        </div>
        <FiscalSequenceManager />
        <DgiiRncRegistryPanel />
        <ErpCoreWorkspace />
        <ErpBackofficeWorkspace />
        <ErpOperationsWorkspace />
      </section>

      <section className="mb-8 space-y-6">
        <div className="flex items-center gap-2 border-t border-slate-200 pt-6">
          <h2 className="text-lg font-bold text-slate-900">
            Simuladores y vistas previas de cálculo (Fases 0–5)
          </h2>
          <Badge tone="info">Cliente / Demo</Badge>
        </div>
        <RdCompliancePlayground />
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
                  <Badge tone={mod.status === 'Web en vivo' ? 'success' : 'info'}>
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
