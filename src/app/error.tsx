"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log the error to our internal database API silently
    const logErrorToDB = async () => {
      try {
        await fetch("/api/system/log", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            modulo: "Frontend / React Error Boundary",
            mensaje_corto: error.message || "Error visual no controlado",
            detalle_tecnico: error.stack || "Sin stack trace",
          }),
        });
      } catch (err) {
        console.error("Fallo al reportar el error interno:", err);
      }
    };

    logErrorToDB();
  }, [error]);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center animate-in fade-in zoom-in duration-500">
      <div className="glass-panel p-8 rounded-2xl max-w-lg border-red-500/30 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
        
        <AlertTriangle className="mx-auto text-red-400 mb-4" size={64} />
        
        <h2 className="text-2xl font-bold text-white mb-2">¡Ups! Algo salió mal</h2>
        <p className="text-[var(--foreground-muted)] mb-6">
          El sistema ha detectado un problema técnico. No te preocupes, el error ha sido capturado automáticamente y enviado al equipo de soporte de SairTech para su revisión en el panel de administración.
        </p>
        
        <button
          onClick={() => reset()}
          className="flex items-center justify-center space-x-2 mx-auto bg-red-500/20 hover:bg-red-500/40 text-red-300 border border-red-500/50 px-6 py-3 rounded-xl transition-all font-medium"
        >
          <RefreshCcw size={18} />
          <span>Intentar Cargar de Nuevo</span>
        </button>
      </div>
    </div>
  );
}
