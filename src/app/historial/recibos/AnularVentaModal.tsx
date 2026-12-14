"use client";

import React, { useState, useEffect } from "react";
import { X, AlertTriangle, Mail } from "lucide-react";
import { solicitarOTPAnulacion, anularVenta, getCorreosParaOTP } from "./actions";

interface AnularVentaModalProps {
  venta: any;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AnularVentaModal({ venta, onClose, onSuccess }: AnularVentaModalProps) {
  const [step, setStep] = useState(1); // 1: Select details, 2: OTP
  const [motivo, setMotivo] = useState("");
  const [accionOrden, setAccionOrden] = useState<'ninguna' | 'entregado' | 'recibido'>('ninguna');
  const [adminEmails, setAdminEmails] = useState<Array<{ id_correo: number; nombre: string; email: string }>>([]);
  const [selectedEmail, setSelectedEmail] = useState("");

  useEffect(() => {
    getCorreosParaOTP().then((res) => {
      if (res.success && res.data && res.data.length > 0) {
        setAdminEmails(res.data);
        setSelectedEmail(res.data[0].email);
      }
    });
  }, []);
  
  const [otpCode, setOtpCode] = useState("");
  const [sessionId] = useState(() => Math.random().toString(36).substring(2));
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleRequestOTP = async () => {
    if (!motivo.trim()) {
      setErrorMsg("Debe ingresar un motivo para la anulación");
      return;
    }
    setErrorMsg("");
    setLoading(true);
    const res = await solicitarOTPAnulacion(selectedEmail, venta.id_venta, sessionId);
    if (res.success) {
      setStep(2);
    } else {
      setErrorMsg(res.error || "Error al solicitar OTP");
    }
    setLoading(false);
  };

  const handleConfirmAnulacion = async () => {
    if (!otpCode.trim() || otpCode.length < 6) {
      setErrorMsg("Ingrese el código OTP completo");
      return;
    }
    setErrorMsg("");
    setLoading(true);
    
    const res = await anularVenta(
      venta.id_venta,
      motivo,
      otpCode,
      sessionId,
      accionOrden
    );

    if (res.success) {
      onSuccess();
    } else {
      setErrorMsg(res.error || "Error al anular la venta");
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-md shadow-2xl relative">
        <div className="flex justify-between items-center mb-4 text-red-500">
          <h3 className="text-xl font-bold flex items-center"><AlertTriangle size={20} className="mr-2"/> Anular Factura #{venta.id_venta}</h3>
          <button onClick={onClose} className="text-foreground-muted hover:text-foreground">
            <X size={20} />
          </button>
        </div>
        
        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-rose-400/10 border border-red-500/20 text-red-400 text-sm">
            {errorMsg}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="bg-orange-500/10 border border-orange-500/20 p-3 rounded-lg text-sm text-orange-600 dark:text-orange-400 mb-2">
              <strong>Atención:</strong> Esta acción revertirá el inventario de los productos y creará un egreso en la caja (excepto si fue al crédito).
            </div>

            <div>
              <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Motivo de Anulación *</label>
              <textarea 
                value={motivo} onChange={e => setMotivo(e.target.value)}
                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-red-500 outline-none resize-none"
                rows={2} placeholder="Escriba por qué se anula esta venta..."
              />
            </div>

            {venta.orden_relacionada && (
              <div>
                <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Estado de Orden de Taller</label>
                <select 
                  value={accionOrden} onChange={(e: any) => setAccionOrden(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-red-500 outline-none"
                >
                  <option value="ninguna">No cambiar estado</option>
                  <option value="recibido">Marcar como Recibido</option>
                  <option value="entregado">Marcar como Entregado</option>
                </select>
                <p className="text-[10px] text-foreground-muted mt-1">Elige qué hacer con la orden de taller asociada a esta factura.</p>
              </div>
            )}

            <div>
              <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1 flex items-center"><Mail size={14} className="mr-1"/> Enviar código OTP a:</label>
              <select 
                value={selectedEmail} onChange={e => setSelectedEmail(e.target.value)}
                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-red-500 outline-none"
              >
                {adminEmails.map(item => (
                  <option key={item.email} value={item.email}>
                    {item.nombre} ({item.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-4 flex justify-end gap-3 border-t border-white/10 mt-2">
              <button onClick={onClose} className="px-4 py-2 rounded-lg text-foreground-muted hover:bg-white/5 transition-colors">Cancelar</button>
              <button 
                onClick={handleRequestOTP} disabled={loading}
                className="px-6 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold transition-colors disabled:opacity-50"
              >
                {loading ? 'Enviando...' : 'Solicitar OTP'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 text-center">
            <p className="text-foreground-muted text-sm mb-4">
              Hemos enviado un código de 6 dígitos a <strong className="text-foreground">{selectedEmail}</strong>.<br/>
              Introdúcelo abajo para confirmar la anulación.
            </p>

            <div>
              <input 
                type="text" 
                maxLength={6}
                value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-48 text-center text-3xl font-black tracking-[0.5em] bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-red-500 focus:border-red-500 outline-none mx-auto"
              />
            </div>

            <div className="pt-4 flex justify-between items-center border-t border-white/10 mt-2">
              <button onClick={() => setStep(1)} className="text-xs text-blue-500 hover:underline">Volver</button>
              <div className="flex gap-3">
                <button onClick={onClose} className="px-4 py-2 rounded-lg text-foreground-muted hover:bg-white/5 transition-colors">Cancelar</button>
                <button 
                  onClick={handleConfirmAnulacion} disabled={loading}
                  className="px-6 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold transition-colors disabled:opacity-50"
                >
                  {loading ? 'Anulando...' : 'Confirmar Anulación'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
