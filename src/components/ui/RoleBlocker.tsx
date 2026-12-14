"use client";

import React, { useState, useEffect } from "react";
import { Lock, KeyRound, ShieldAlert } from "lucide-react";
import { authorizeAction } from "@/app/actions/authActions";

interface RoleBlockerProps {
  children: React.ReactNode;
  requiredPermission: string;
  moduleName?: string;
}

export default function RoleBlocker({ children, requiredPermission, moduleName = "esta área" }: RoleBlockerProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'pin' | 'otp'>('pin');
  const [otpCode, setOtpCode] = useState("");
  const [otpHash, setOtpHash] = useState("");
  const [otpTimestamp, setOtpTimestamp] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [sentToEmail, setSentToEmail] = useState("");

  // We could persist the unlock in sessionStorage for a few minutes so they don't have to re-enter it every time they refresh,
  // but in a Kiosk mode, it's safer to require it every time the component mounts.
  
  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) return;
    
    setLoading(true);
    setError("");
    
    const res = await authorizeAction(pin, requiredPermission);
    if (res.success) {
      setIsUnlocked(true);
    } else {
      setError(res.error || "PIN incorrecto");
      setPin(""); // Clear on error
    }
    
    setLoading(false);
  };

  const handleSendOTP = async () => {
    setOtpLoading(true);
    setError("");
    try {
      const res = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: `Desbloqueo de Área: ${moduleName}`, storeName: 'Administración' })
      });
      const data = await res.json();
      if (data.success) {
        setOtpHash(data.hash);
        setOtpTimestamp(data.timestamp);
        setSentToEmail(data.sentTo || "");
        setOtpSent(true);
        setMode('otp');
      } else {
        setError(data.error || "Error enviando OTP");
      }
    } catch (e) {
      setError("Error de red enviando OTP");
    }
    setOtpLoading(false);
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length < 6) return;
    
    setLoading(true);
    setError("");
    
    try {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otpCode, hash: otpHash, timestamp: otpTimestamp })
      });
      const data = await res.json();
      if (data.success) {
        setIsUnlocked(true);
      } else {
        setError(data.error || "OTP incorrecto");
      }
    } catch (e) {
      setError("Error verificando OTP");
    }
    setLoading(false);
  };

  if (isUnlocked) {
    return <>{children}</>;
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] animate-in fade-in zoom-in duration-500">
      <div className="glass-panel max-w-md w-full p-8 rounded-2xl shadow-2xl border-t border-white/10 text-center relative overflow-hidden">
        
        {/* Background decoration */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/10 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-red-500/10 rounded-full blur-3xl"></div>

        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-slate-800 to-black flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_rgba(0,0,0,0.5)] border border-slate-700">
          <Lock size={36} className="text-primary animate-pulse" />
        </div>
        
        <h2 className="text-2xl font-bold text-foreground mb-2">Área Restringida</h2>
        <p className="text-[var(--foreground-muted)] mb-8 text-sm">
          {mode === 'pin' ? `Ingrese su PIN de empleado para acceder a ${moduleName}.` : `Ingrese el código OTP enviado a ${sentToEmail || 'su correo administrativo'}.`}
        </p>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center gap-2 text-red-400 text-sm animate-shake">
            <ShieldAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        {mode === 'pin' ? (
          <form onSubmit={handleVerify} className="space-y-6">
            <div className="relative max-w-[200px] mx-auto">
              <KeyRound size={20} className="absolute left-4 top-3.5 text-foreground-muted" />
              <input
                type="password"
                value={pin}
                onChange={(e) => {
                   const val = e.target.value.replace(/\D/g, '').slice(0,6);
                   setPin(val);
                }}
                className="w-full bg-black/40 border border-[var(--surface-border)] rounded-xl pl-12 pr-4 py-3 text-center text-2xl tracking-[0.5em] text-foreground focus:outline-none focus:border-primary transition-colors font-mono"
                placeholder="••••"
                maxLength={6}
                autoFocus
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              disabled={loading || pin.length < 4}
              className="w-full bg-primary hover:bg-blue-600 text-white font-bold py-3 px-4 rounded-xl shadow-lg shadow-primary/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Verificando..." : "Desbloquear"}
            </button>
            
            <button 
              type="button"
              onClick={handleSendOTP}
              disabled={otpLoading}
              className="mt-4 text-xs text-primary hover:text-blue-400 underline transition-colors"
            >
              {otpLoading ? "Enviando código..." : "¿Olvidó su PIN? Enviar código OTP al Administrador"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOTP} className="space-y-6">
            <div className="relative max-w-[220px] mx-auto">
              <KeyRound size={20} className="absolute left-4 top-3.5 text-foreground-muted" />
              <input
                type="text"
                value={otpCode}
                onChange={(e) => {
                   const val = e.target.value.replace(/\D/g, '').slice(0,6);
                   setOtpCode(val);
                }}
                className="w-full bg-black/40 border border-[var(--surface-border)] rounded-xl pl-12 pr-4 py-3 text-center text-2xl tracking-[0.5em] text-foreground focus:outline-none focus:border-emerald-500 transition-colors font-mono"
                placeholder="••••••"
                maxLength={6}
                autoFocus
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-4 rounded-xl shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Verificando..." : "Validar Código OTP"}
            </button>

            <button 
              type="button"
              onClick={() => { setMode('pin'); setError(""); }}
              className="mt-4 text-xs text-foreground-muted hover:text-foreground underline transition-colors"
            >
              Volver al PIN
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
