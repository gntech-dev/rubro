import { DgiiRncRegistryPanel } from '../../components/dgii-rnc-registry-panel';
import { FiscalSequenceManager } from '../../components/fiscal-sequence-manager';

export default function FiscalPage() {
  return (
    <div className="space-y-5">
      <FiscalSequenceManager />
      <DgiiRncRegistryPanel />
    </div>
  );
}
