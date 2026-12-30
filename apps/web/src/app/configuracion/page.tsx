import { SettingsWorkspace } from '../../components/settings-workspace';

export default function ConfiguracionPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Configuración</h1>
        <p className="text-xs text-slate-600">
          Administra los datos fiscales de tu empresa, sucursales, usuarios y certificado digital.
        </p>
      </div>
      <SettingsWorkspace />
    </div>
  );
}
