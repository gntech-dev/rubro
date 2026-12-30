import { ErpOperationsWorkspace } from '../../components/erp-operations-workspace';

export default function OperacionesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Inventario, Tesorería y Reportes DGII</h1>
        <p className="text-xs text-slate-600">
          Almacenes, existencias, Kárdex inmutable, cuentas bancarias/pagos y exportación TXT de
          Formatos 606, 607, 608 y 609.
        </p>
      </div>
      <ErpOperationsWorkspace />
    </div>
  );
}
