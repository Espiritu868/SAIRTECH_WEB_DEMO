"use client";

import React from "react";
import { useTheme } from "@/context/ThemeContext";
import { Building2, Palette, Moon, Sun } from "lucide-react";

export default function EmpresaPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Configuración de la Empresa</h1>
          <p className="text-foreground-muted mt-1">Preferencias y ajustes de tu entorno de trabajo</p>
        </div>
        <Building2 className="text-primary w-8 h-8 opacity-50" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Tarjeta de Apariencia */}
        <div className="glass-panel p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--primary-glow)] rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
          
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 bg-[var(--surface-border)] rounded-lg">
              <Palette className="text-primary" size={20} />
            </div>
            <h2 className="text-lg font-bold text-foreground">Apariencia Visual</h2>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-background border border-[var(--surface-border)] rounded-xl">
              <div>
                <p className="font-semibold text-foreground">Modo de Visualización</p>
                <p className="text-sm text-foreground-muted">
                  {theme === "dark" ? "Modo Oscuro activado para reducir fatiga visual." : "Modo Claro activado para mayor visibilidad diurna."}
                </p>
              </div>
              
              <button
                onClick={toggleTheme}
                className="relative inline-flex h-8 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background bg-slate-400 dark:bg-slate-700"
                role="switch"
                aria-checked={theme === "dark"}
              >
                <span className="sr-only">Toggle Theme</span>
                <span
                  className={`pointer-events-none relative inline-block h-7 w-7 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${theme === "dark" ? "translate-x-6" : "translate-x-0"}`}
                >
                  <span
                    className={`absolute inset-0 flex h-full w-full items-center justify-center transition-opacity ${theme === "dark" ? "opacity-0 duration-100 ease-out" : "opacity-100 duration-200 ease-in"}`}
                    aria-hidden="true"
                  >
                    <Sun className="h-4 w-4 text-orange-500" />
                  </span>
                  <span
                    className={`absolute inset-0 flex h-full w-full items-center justify-center transition-opacity ${theme === "dark" ? "opacity-100 duration-200 ease-in" : "opacity-0 duration-100 ease-out"}`}
                    aria-hidden="true"
                  >
                    <Moon className="h-4 w-4 text-slate-700" />
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Futuras Configuraciones */}
        <div className="glass-panel p-6 rounded-2xl relative overflow-hidden opacity-70">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 bg-[var(--surface-border)] rounded-lg">
              <Building2 className="text-foreground-muted" size={20} />
            </div>
            <h2 className="text-lg font-bold text-foreground">Datos de Facturación</h2>
          </div>
          <div className="p-4 bg-background border border-[var(--surface-border)] border-dashed rounded-xl flex items-center justify-center h-24">
            <p className="text-sm text-foreground-muted text-center">Configuraciones de empresa próximamente...</p>
          </div>
        </div>

      </div>
    </div>
  );
}
