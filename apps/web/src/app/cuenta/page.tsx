import { AuthPanel } from '../../components/auth-panel';

export default function CuentaPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cuenta y Acceso</h1>
        <p className="text-xs text-slate-600">
          Registro e inicio de sesión persistente en PostgreSQL con control de roles (RBAC).
        </p>
      </div>
      <AuthPanel />
    </div>
  );
}
