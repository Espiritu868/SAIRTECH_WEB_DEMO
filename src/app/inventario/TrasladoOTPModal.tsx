"use client";

import React, { useState, useEffect } from "react";
import { X, ShieldAlert, Mail, Loader2, CheckCircle2 } from "lucide-react";
import { solicitarOTPTraslado, getCorreosParaTrasladosOTP } from "./traslados/actions";

interface TrasladoOTPModalProps {
  onClose: () => void;
  onConfirm: (otp: string, hash: string, timestamp: number) => Promise<{ success: boolean; error?: string }>;
}

export default function TrasladoOTPModal({ onClose, onConfirm }: TrasladoOTPModalProps) {
  const [step, setStep] = useState(1); // 1: Seleccionar Email, 2: Ingresar OTP
  const [adminEmails, setAdminEmails] = useState<Array<{ id_correo: number; nombre: string; email: string }>>([]);
  const [selectedEmail, setSelectedEmail] = useState("");

  useEffect(() => {
    getCorreosParaTrasladosOTP().then((res) => {
      if (res.success && res.data && res.data.length > 0) {
        setAdminEmails(res.data);
        setSelectedEmail(res.data[0].email);
      }
    });
  }, []);
  
  const [otpCode, setOtpCode] = useState("");
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [sessionId] = useState(() => Math.random().toString(36).substring(2));
  const [hashData, setHashData] = useState<{hash: string, timestamp: number} | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleRequestOTP = async () => {
    setErrorMsg("");
    setSuccessMsg("");
    setDemoOtp(null);
    setLoading(true);
    const res = await solicitarOTPTraslado(selectedEmail, sessionId);
    if (res.success && res.hash && res.timestamp) {
      setHashData({ hash: res.hash, timestamp: res.timestamp });
      setDemoOtp(res.demoOtp || null);
      setStep(2);
    } else {
      setErrorMsg(res.error || "Error al solicitar OTP");
    }
    setLoading(false);
  };

  const handleConfirm = async () => {
    if (loading || successMsg) return;
    const cleanCode = otpCode.trim();
    if (!cleanCode || cleanCode.length < 6) {
      setErrorMsg("Ingrese el código OTP completo (6 dígitos)");
      return;
    }
    if (!hashData) {
      setErrorMsg("Error interno: Falta hash de seguridad.");
      return;
    }
    setErrorMsg("");
    setLoading(true);
    let completed = false;
    try {
      const res = await onConfirm(cleanCode, hashData.hash, hashData.timestamp);
      if (res.success) {
        completed = true;
        setSuccessMsg("¡Traslado autorizado y completado exitosamente!");
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setErrorMsg(res.error || "Error al procesar el traslado.");
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Error inesperado al autorizar traslado.");
    } finally {
      if (!completed) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-md shadow-2xl relative">
        <div className="flex justify-between items-center mb-4 text-blue-500">
          <h3 className="text-xl font-bold flex items-center"><ShieldAlert size={20} className="mr-2"/> Autorizar Traslado</h3>
          <button onClick={onClose} disabled={loading || !!successMsg} className="text-foreground-muted hover:text-foreground disabled:opacity-50">
            <X size={20} />
          </button>
        </div>
        
        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-red-500/30 text-red-500 text-sm font-semibold animate-in fade-in">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-sm font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 size={18} />
            {successMsg}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-lg text-sm text-blue-600 dark:text-blue-400 mb-2">
              <strong>Seguridad:</strong> Para proceder con el traslado de inventario, se requiere un código de autorización enviado al correo de un administrador.
            </div>

            <div>
              <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Solicitar a *</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-3 text-foreground-muted" />
                <select 
                  value={selectedEmail} onChange={e => setSelectedEmail(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg pl-9 pr-4 py-2 text-foreground focus:border-blue-500 outline-none appearance-none"
                >
                  {adminEmails.map(item => (
                    <option key={item.email} value={item.email}>
                      {item.nombre} ({item.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-[var(--surface-border)]">
              <button onClick={onClose} disabled={loading} className="px-4 py-2 text-sm font-semibold text-foreground-muted hover:text-foreground transition-colors disabled:opacity-50">
                Cancelar
              </button>
              <button onClick={handleRequestOTP} disabled={loading} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold transition-colors shadow-lg shadow-blue-500/20 disabled:opacity-50 flex items-center gap-2">
                {loading && <Loader2 size={16} className="animate-spin" />}
                {loading ? 'Enviando...' : 'Enviar Código OTP'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="text-center">
              {demoOtp ? (
                <div className="mb-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-sm space-y-2">
                  <p className="font-bold uppercase tracking-wider text-xs">Modo Demostración — Código OTP en pantalla</p>
                  <div className="flex items-center justify-center gap-3">
                    <span className="font-mono text-2xl font-black tracking-[0.25em] px-3 py-1 rounded-lg bg-amber-500/20 text-amber-900 dark:text-amber-100">
                      {demoOtp}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpCode(demoOtp);
                        setErrorMsg("");
                      }}
                      disabled={loading || !!successMsg}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-50"
                    >
                      Usar código
                    </button>
                  </div>
                  <p className="text-xs opacity-80">Envío SMTP omitido en demo ({selectedEmail}).</p>
                </div>
              ) : (
                <>
                  <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 p-3 rounded-lg text-sm inline-block mb-4">
                    Código enviado a <strong>{selectedEmail}</strong>
                  </div>
                  <p className="text-sm text-foreground-muted mb-4">Revisa la bandeja de entrada (y la de SPAM) e ingresa el código de 6 dígitos.</p>
                </>
              )}
              
              <input 
                type="text" 
                maxLength={6}
                value={otpCode}
                onChange={e => {
                  setOtpCode(e.target.value.replace(/\D/g, ''));
                  setErrorMsg("");
                }}
                disabled={loading || !!successMsg}
                placeholder="000000"
                className="w-36 text-center text-3xl font-bold tracking-[0.2em] bg-slate-100 dark:bg-black/40 border-2 border-[var(--surface-border)] rounded-xl py-3 text-foreground focus:border-blue-500 outline-none uppercase disabled:opacity-60"
                autoFocus
              />
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-[var(--surface-border)]">
              <button onClick={() => { setStep(1); setDemoOtp(null); setOtpCode(""); setErrorMsg(""); }} disabled={loading || !!successMsg} className="px-4 py-2 text-sm font-semibold text-foreground-muted hover:text-foreground transition-colors disabled:opacity-50">
                Volver
              </button>
              <button onClick={handleConfirm} disabled={loading || !!successMsg || otpCode.length < 6} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-semibold transition-colors shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center gap-2">
                {loading && !successMsg && <Loader2 size={16} className="animate-spin" />}
                {successMsg ? 'Traslado completado' : loading ? 'Procesando traslado...' : 'Confirmar y Trasladar'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
