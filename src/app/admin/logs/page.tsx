import LogsClient from "./LogsClient";

import RoleBlocker from "@/components/ui/RoleBlocker";

export default function LogsPage() {
  return (
    <RoleBlocker requiredPermission="ver_logs" moduleName="Log de Errores">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-red-500 mb-2">Log de Errores</h1>
          <p className="text-[var(--foreground-muted)]">Sistema de trazabilidad de problemas técnicos y reporte de excepciones globales.</p>
        </div>
        <LogsClient />
      </div>
    </RoleBlocker>
  );
}
