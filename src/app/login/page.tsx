"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck, ChevronRight, Activity, Sparkles } from "lucide-react";
import InstallPWA from "@/components/InstallPWA";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isExpired = searchParams?.get('expired') === 'true';

  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState(isExpired ? "Tu sesión ha expirado por inactividad. Por favor, ingresa tu firma nuevamente." : "");

  const submitCredentials = async (payload: { usuario?: string; password: string }, isDemo = false) => {
    if (isDemo) {
      setDemoLoading(true);
    } else {
      setLoading(true);
    }
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        // Redirigir al inicio, el middleware dejará pasar ahora
        window.location.href = data.redirect || "/";
      } else {
        setError(data.error || "Firma digital no válida.");
      }
    } catch (err) {
      setError("Error de red. Verifique su conexión.");
    } finally {
      setLoading(false);
      setDemoLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError("Por favor, ingrese su contraseña (firma digital).");
      return;
    }

    await submitCredentials({ password }, false);
  };

  const handleDemoLogin = async () => {
    setPassword("demo1234");
    await submitCredentials({ usuario: "admin@demo.com", password: "demo1234" }, true);
  };

  return (
    <div className="min-h-[calc(100vh-1.75rem)] flex items-center justify-center bg-[var(--background)] relative overflow-hidden">
      {/* Background Decorators */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 rounded-full blur-[100px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-accent/20 rounded-full blur-[100px]" />
      </div>

      <div className="w-full max-w-md animate-in slide-in-from-bottom-8 duration-500 fade-in zoom-in-95">
        <InstallPWA />
        <div className="bg-white/80 dark:bg-black/40 backdrop-blur-2xl border border-white/20 dark:border-white/10 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.5)] p-8">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-tr from-primary to-accent rounded-2xl flex items-center justify-center shadow-lg shadow-primary/20 mb-4 transform hover:scale-105 transition-transform duration-300">
              <Activity className="text-white w-8 h-8" />
            </div>
            <h1 className="text-2xl font-black text-foreground tracking-wide text-center">SairTech OS</h1>
            <p className="text-foreground-muted text-sm mt-1 text-center">Acceso Seguro al Sistema</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2">
                Firma Digital (Contraseña)
              </label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-foreground-muted group-focus-within:text-primary transition-colors">
                  <Lock size={18} />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-3 border border-[var(--surface-border)] rounded-xl bg-black/5 dark:bg-black/20 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all duration-200"
                  placeholder="••••••••"
                  autoFocus
                />
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-2 animate-in slide-in-from-top-2 duration-300">
                <ShieldCheck className="text-red-500 shrink-0 mt-0.5" size={16} />
                <p className="text-sm text-red-500 font-medium">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || demoLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-white bg-gradient-to-r from-primary to-accent hover:from-primary/90 hover:to-accent/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed group"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Ingresar al Sistema
                  <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[var(--surface-border)] space-y-2.5">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading || demoLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 shadow-lg shadow-amber-500/25 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-400 transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              {demoLoading ? (
                <div className="w-5 h-5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
              ) : (
                <>
                  <Sparkles size={18} />
                  Ingresar como Admin Demo
                </>
              )}
            </button>
            <p className="text-[11px] text-center text-foreground-muted">
              Acceso directo: <span className="font-mono font-semibold text-foreground">admin@demo.com</span> / <span className="font-mono font-semibold text-foreground">demo1234</span> · PIN <span className="font-mono font-semibold text-foreground">1234</span>
            </p>
          </div>
          
          <div className="mt-6 text-center text-xs font-medium text-foreground-muted/60">
            &copy; {new Date().getFullYear()} SairTech. Todos los derechos reservados.
          </div>
        </div>
      </div>
    </div>
  );
}
