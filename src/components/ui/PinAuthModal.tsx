"use client";

import React, { useState } from "react";
import { Lock, KeyRound, ShieldAlert, X } from "lucide-react";
import { authorizeAction } from "@/app/actions/authActions";

interface PinAuthModalProps {
  requiredPermission?: string;
  onSuccess: (user: any) => void;
  onCancel: () => void;
  title?: string;
  description?: string;
}

export default function PinAuthModal({ 
  requiredPermission, 
  onSuccess, 
  onCancel,
  title = "Autorización Requerida",
  description = "Ingrese su PIN para continuar."
}: PinAuthModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'pin' | 'otp'>('pin');
  const [otpCode, setOtpCode] = useState("");
  const [otpHash, setOtpHash] = useState("");
  const [otpTimestamp, setOtpTimestamp] = useState(0);
  const [otpLoading, setOtpLoading] = useState(false);
  const [sentToEmail, setSentToEmail] = useState("");

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) return;
    
    setLoading(true);
    setError("");
    
    const res = await authorizeAction(pin, requiredPermission);
    if (res.success) {
      onSuccess(res.user);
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
        body: JSON.stringify({ action: title, storeName: 'Sistema' })
      });
      const data = await res.json();
      if (data.success) {
        setOtpHash(data.hash);
        setOtpTimestamp(data.timestamp);
        setSentToEmail(data.sentTo || "");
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
        // Mock a user with full permissions for the OTP flow since it's the admin
        onSuccess({ id: 0, nombre: "Administrador (OTP)", rol: "Administrador", permisos: {} });
      } else {
        setError(data.error || "OTP incorrecto");
      }
    } catch (e) {
      setError("Error verificando OTP");
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="glass-panel max-w-sm w-full p-6 rounded-2xl shadow-2xl border-t border-white/10 text-center relative overflow-hidden animate-in zoom-in-95">
        
        <button 
          onClick={onCancel}
          className="absolute top-4 right-4 text-foreground-muted hover:text-white transition-colors"
        >
          <X size={20} />
        </button>

        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-slate-800 to-black flex items-center justify-center mx-auto mb-4 shadow-lg border border-slate-700">
          <Lock size={28} className="text-primary animate-pulse" />
        </div>
        
        <h2 className="text-xl font-bold text-foreground mb-1">{title}</h2>
        <p className="text-[var(--foreground-muted)] mb-6 text-sm">
          {mode === 'pin' ? description : `Ingrese el código OTP enviado a ${sentToEmail || 'su correo administrativo'}.`}
        </p>

        {error && (
          <div className="mb-4 p-2 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center gap-2 text-red-400 text-xs animate-shake">
            <ShieldAlert size={14} />
            <span>{error}</span>
          </div>
        )}

        {mode === 'pin' ? (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="relative max-w-[180px] mx-auto">
              <KeyRound size={18} className="absolute left-3 top-3 text-foreground-muted" />
              <input
                type="password"
                value={pin}
                onChange={(e) => {
                   const val = e.target.value.replace(/\D/g, '').slice(0,6);
                   setPin(val);
                }}
                className="w-full bg-black/40 border border-[var(--surface-border)] rounded-xl pl-10 pr-4 py-2 text-center text-xl tracking-[0.5em] text-foreground focus:outline-none focus:border-primary transition-colors font-mono"
                placeholder="••••"
                maxLength={6}
                autoFocus
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              disabled={loading || pin.length < 4}
              className="w-full bg-primary hover:bg-blue-600 text-white font-bold py-2.5 px-4 rounded-xl shadow-lg shadow-primary/20 transition-all disabled:opacity-50"
            >
              {loading ? "Verificando..." : "Confirmar"}
            </button>

            <button 
              type="button"
              onClick={handleSendOTP}
              disabled={otpLoading}
              className="mt-2 text-xs text-primary hover:text-blue-400 underline transition-colors"
            >
              {otpLoading ? "Enviando código..." : "¿Olvidó su PIN? OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOTP} className="space-y-4">
            <div className="relative max-w-[200px] mx-auto">
              <KeyRound size={18} className="absolute left-3 top-3 text-foreground-muted" />
              <input
                type="text"
                value={otpCode}
                onChange={(e) => {
                   const val = e.target.value.replace(/\D/g, '').slice(0,6);
                   setOtpCode(val);
                }}
                className="w-full bg-black/40 border border-[var(--surface-border)] rounded-xl pl-10 pr-4 py-2 text-center text-xl tracking-[0.5em] text-foreground focus:outline-none focus:border-emerald-500 transition-colors font-mono"
                placeholder="••••••"
                maxLength={6}
                autoFocus
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50"
            >
              {loading ? "Verificando..." : "Validar OTP"}
            </button>

            <button 
              type="button"
              onClick={() => { setMode('pin'); setError(""); }}
              className="mt-2 text-xs text-foreground-muted hover:text-foreground underline transition-colors"
            >
              Volver al PIN
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
