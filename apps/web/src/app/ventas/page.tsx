import { ErpCoreWorkspace } from '../../components/erp-core-workspace';

export default function VentasPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Ventas y Clientes</h1>
        <p className="text-xs text-slate-600">
          Gestión de clientes (con búsqueda en padrón DGII), catálogo de artículos/servicios y
          facturación NCF serie B / e-CF.
        </p>
      </div>
      <ErpCoreWorkspace />
    </div>
  );
}
