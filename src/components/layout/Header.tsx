"use client";
import React from "react";
import { useStore } from "@/context/StoreContext";
import { useTheme } from "@/context/ThemeContext";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { Lock, Sun, Moon, Monitor, Building2 } from "lucide-react";

export default function Header() {
  const { activeStoreId, setActiveStoreId, boundStoreName, stores } = useStore();
  const { theme, toggleTheme } = useTheme();

  const pathname = usePathname();
  const [user, setUser] = useState<{ userName: string, rol: string } | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    fetch('/api/auth/session')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.user) {
          setUser(data.user as { userName: string, rol: string });
        }
      });
  }, []);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  if (pathname === '/login') return null;

  const initials = user?.userName ? user.userName.substring(0, 2).toUpperCase() : "U";

  return (
    <header className="sticky top-7 h-20 glass-panel border-b-0 border-l-0 border-r-0 md:ml-64 flex items-center justify-between pl-16 pr-4 md:px-8 z-30 print:hidden no-print">
      
      {/* Título de la sección actual */}
      <div>
        <h2 className="text-xl font-bold text-foreground tracking-wide hidden md:block">Sistema Inteligente</h2>
      </div>

      {/* Selector de Sucursal Demo (sin bloqueo de dispositivo) */}
      <div className="flex items-center space-x-3 md:space-x-4">
        {stores.length > 1 ? (
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-xl">
            <Building2 size={16} className="text-emerald-500 shrink-0" />
            <select
              aria-label="Seleccionar sucursal activa"
              value={activeStoreId ?? ""}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                if (Number.isInteger(nextId) && nextId > 0) {
                  setActiveStoreId(nextId);
                }
              }}
              className="bg-transparent text-xs md:text-sm font-bold text-emerald-600 dark:text-emerald-400 focus:outline-none cursor-pointer pr-1"
            >
              {stores.map((store) => (
                <option
                  key={store.IdTienda}
                  value={store.IdTienda}
                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  {store.Nombre}
                </option>
              ))}
            </select>
          </div>
        ) : boundStoreName ? (
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 md:px-4 rounded-xl">
            <Building2 size={16} className="text-emerald-500 shrink-0" />
            <span className="text-xs md:text-sm font-bold text-emerald-500 hidden md:block">
              {boundStoreName}
            </span>
          </div>
        ) : null}

        <div className="flex items-center space-x-3">
          {/* Theme Toggle */}
          <button 
            onClick={toggleTheme} 
            className="p-2 rounded-xl bg-surface-border/50 text-foreground-muted hover:text-foreground hover:bg-surface-border transition-colors outline-none focus:ring-2 focus:ring-primary/50"
            title="Cambiar tema"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {/* Perfil (Terminal Compartida) */}
          <div className="relative">
            <button 
              onClick={() => setShowDropdown(!showDropdown)}
              className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-500 p-0.5 shadow-[0_0_15px_rgba(6,182,212,0.5)] focus:outline-none transition-transform hover:scale-105"
              title="Opciones de Terminal"
            >
              <div className="w-full h-full bg-[var(--background)] rounded-full flex items-center justify-center text-sm font-bold">
                <Monitor size={18} className="text-cyan-500" />
              </div>
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-[var(--surface-border)] overflow-hidden animate-in fade-in slide-in-from-top-2">
                <div className="px-4 py-3 border-b border-[var(--surface-border)] bg-cyan-500/5">
                  <p className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Monitor size={14} className="text-cyan-500" /> Terminal Compartida
                  </p>
                  <p className="text-xs text-foreground-muted mt-1">Desbloqueada por: <strong className="text-foreground">{user?.userName || 'Usuario'}</strong></p>
                </div>
                <button 
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-3 text-sm text-red-500 hover:bg-red-500/10 font-bold transition-colors flex items-center gap-2"
                >
                  <Lock size={16} /> Bloquear Terminal (Salir)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
