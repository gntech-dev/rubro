import { DgiiRncRegistryPanel } from '../../components/dgii-rnc-registry-panel';
import { FiscalSequenceManager } from '../../components/fiscal-sequence-manager';

export default function FiscalPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Fiscal y DGII</h1>
        <p className="text-xs text-slate-600">
          Administración de rangos manuales de comprobantes fiscales (Serie B y e-CF) y caché local
          del padrón diario de contribuyentes (TXT/CSV).
        </p>
      </div>
      <FiscalSequenceManager />
      <DgiiRncRegistryPanel />
    </div>
  );
}
