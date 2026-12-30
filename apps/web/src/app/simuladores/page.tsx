import { Badge } from '@rubro/ui';
import { EcfInvoicePreview } from '../../components/ecf-invoice-preview';
import { KardexAndMatchPreview } from '../../components/kardex-and-match-preview';
import { PayrollAndBenefitsPreview } from '../../components/payroll-and-benefits-preview';
import { PosAndAccountingPreview } from '../../components/pos-and-accounting-preview';
import { RdCompliancePlayground } from '../../components/rd-compliance-playground';
import { TreasuryAndDgiiPreview } from '../../components/treasury-and-dgii-preview';

export default function SimuladoresPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold text-slate-900">Simuladores y Vistas Previas</h1>
        <Badge tone="info">Cálculo local / Demo</Badge>
      </div>
      <p className="text-xs text-slate-600">
        Calculadoras locales (sin escritura en base de datos) para probar validaciones DGII, XML
        e-CF, costo promedio, cotejo de 3 vías, nómina TSS/ISR y POS.
      </p>
      <RdCompliancePlayground />
      <EcfInvoicePreview />
      <KardexAndMatchPreview />
      <TreasuryAndDgiiPreview />
      <PayrollAndBenefitsPreview />
      <PosAndAccountingPreview />
    </div>
  );
}
