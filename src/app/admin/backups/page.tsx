import RoleBlocker from "@/components/ui/RoleBlocker";
import { DatabaseBackup, RotateCcw, ShieldAlert } from "lucide-react";

export default function BackupsPage() {
  return (
    <RoleBlocker requiredPermission="ver_reportes" moduleName="Respaldos de Base de Datos">
      <div className="space-y-6 animate-in fade-in zoom-in duration-500">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Respaldos de Base de Datos</h1>
          <p className="text-[var(--foreground-muted)]">
            Genera y restaura copias de seguridad del sistema SQL Server.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 flex items-center gap-3">
          <ShieldAlert size={22} className="shrink-0 text-amber-500" />
          <div>
            <p className="font-bold text-sm">Deshabilitado en Modo Demostración</p>
            <p className="text-xs opacity-85">
              La creación y restauración de copias de seguridad está bloqueada en este entorno comercial de prueba.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="glass-panel p-6 rounded-xl space-y-4 opacity-80">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-primary/10 text-primary">
                <DatabaseBackup size={24} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">Generar Respaldo</h2>
                <p className="text-xs text-[var(--foreground-muted)]">Crear copia completa (.bak) de la base de datos.</p>
              </div>
            </div>
            <button
              type="button"
              disabled
              className="w-full py-2.5 px-4 rounded-lg bg-slate-500/20 text-foreground-muted font-semibold text-sm cursor-not-allowed border border-[var(--surface-border)]"
            >
              Deshabilitado en Modo Demostración
            </button>
          </div>

          <div className="glass-panel p-6 rounded-xl space-y-4 opacity-80">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500">
                <RotateCcw size={24} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">Restaurar Respaldo</h2>
                <p className="text-xs text-[var(--foreground-muted)]">Restaurar el sistema desde una copia de seguridad previa.</p>
              </div>
            </div>
            <button
              type="button"
              disabled
              className="w-full py-2.5 px-4 rounded-lg bg-slate-500/20 text-foreground-muted font-semibold text-sm cursor-not-allowed border border-[var(--surface-border)]"
            >
              Deshabilitado en Modo Demostración
            </button>
          </div>
        </div>
      </div>
    </RoleBlocker>
  );
}
