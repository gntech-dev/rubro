import { AuditLogPanel } from '../../components/audit-log-panel';

export default function AuditoriaPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Auditoría</h1>
        <p className="text-xs text-slate-600">
          Historial de operaciones sensibles y cambios administrativos.
        </p>
      </div>
      <AuditLogPanel />
    </div>
  );
}
