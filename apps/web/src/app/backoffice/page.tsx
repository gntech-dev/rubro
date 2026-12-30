import { ErpBackofficeWorkspace } from '../../components/erp-backoffice-workspace';

export default function BackofficePage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Back-Office</h1>
        <p className="text-xs text-slate-600">
          Proveedores y reglas de retención, empleados y nómina RD (TSS/INFOTEP/ISR), y contabilidad
          de partida doble.
        </p>
      </div>
      <ErpBackofficeWorkspace />
    </div>
  );
}
