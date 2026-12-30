import { Badge } from '@rubro/ui';
import { EcfInvoicePreview } from '../../components/ecf-invoice-preview';
import { KardexAndMatchPreview } from '../../components/kardex-and-match-preview';
import { PayrollAndBenefitsPreview } from '../../components/payroll-and-benefits-preview';
import { PosAndAccountingPreview } from '../../components/pos-and-accounting-preview';
import { RdCompliancePlayground } from '../../components/rd-compliance-playground';
import { TreasuryAndDgiiPreview } from '../../components/treasury-and-dgii-preview';

export default function SimuladoresPage() {
  return (
    <div className="space-y-5 [&_.grid>*]:min-w-0 [&_input]:max-w-full [&_select]:max-w-full [&_pre]:max-w-full [&_pre]:overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900">
        <p>
          Calculadoras locales (sin escritura en base de datos) para probar validaciones DGII, XML
          e-CF, costo promedio, cotejo de 3 vías, nómina TSS/ISR y POS.
        </p>
        <Badge tone="info">Cálculo local / Demo</Badge>
      </div>
      <RdCompliancePlayground />
      <EcfInvoicePreview />
      <KardexAndMatchPreview />
      <TreasuryAndDgiiPreview />
      <PayrollAndBenefitsPreview />
      <PosAndAccountingPreview />
    </div>
  );
}
