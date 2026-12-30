import { PurchasingWorkspace } from '../../components/purchasing-workspace';

export default function ComprasPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Compras</h1>
        <p className="text-xs text-slate-600">
          Gestión de órdenes de compra, aprobaciones y facturas de proveedor.
        </p>
      </div>
      <PurchasingWorkspace />
    </div>
  );
}
