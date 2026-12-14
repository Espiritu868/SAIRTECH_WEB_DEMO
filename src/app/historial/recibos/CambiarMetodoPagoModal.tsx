"use client";

import React, { useState } from "react";
import { X, CreditCard, Banknote, Smartphone, ShieldCheck, Lock, AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { cambiarMetodoPago } from "./actions";

interface CambiarMetodoPagoModalProps {
  venta: any;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CambiarMetodoPagoModal({ venta, onClose, onSuccess }: CambiarMetodoPagoModalProps) {
  // Inicializamos con el método alternativo más probable
  const metodoActual = venta.metodo_pago || "Efectivo";
  const defaultNext = metodoActual === "Efectivo" ? "Transferencia" : "Efectivo";

  const [nuevoMetodo, setNuevoMetodo] = useState<"Efectivo" | "Transferencia" | "Tarjeta">(defaultNext as any);
  const [referencia, setReferencia] = useState("");
  const [passwordFirma, setPasswordFirma] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const isCajaCerrada = venta.caja_estado === "Cerrada";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCajaCerrada) {
      setErrorMsg("No se puede modificar una venta de un turno de caja que ya fue cerrado.");
      return;
    }

    if (nuevoMetodo === metodoActual) {
      setErrorMsg(`El nuevo método debe ser diferente al actual (${metodoActual}).`);
      return;
    }

    if (!passwordFirma.trim()) {
      setErrorMsg("Ingrese su contraseña o PIN para autorizar la corrección contable.");
      return;
    }

    setErrorMsg("");
    setLoading(true);

    try {
      const res = await cambiarMetodoPago(
        venta.id_venta,
        nuevoMetodo,
        passwordFirma,
        referencia
      );

      if (res.success) {
        setSuccessMsg(res.message || "Método de pago corregido exitosamente.");
        setTimeout(() => {
          onSuccess();
        }, 1200);
      } else {
        setErrorMsg(res.error || "No se pudo actualizar el método de pago.");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Error al procesar la solicitud.");
    } finally {
      setLoading(false);
    }
  };

  const METODOS = [
    {
      id: "Efectivo",
      label: "Efectivo",
      icon: Banknote,
      color: "emerald",
      desc: "Dinero físico en gaveta de caja"
    },
    {
      id: "Transferencia",
      label: "Transferencia",
      icon: Smartphone,
      color: "cyan",
      desc: "Depósito o transferencia bancaria"
    },
    {
      id: "Tarjeta",
      label: "Tarjeta",
      icon: CreditCard,
      color: "purple",
      desc: "Pago con tarjeta POS / POS virtual"
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-background border border-[var(--surface-border)] rounded-2xl p-6 w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
        {/* ENCABEZADO */}
        <div className="flex justify-between items-start mb-4 pb-3 border-b border-[var(--surface-border)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center font-bold">
              <CreditCard size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-foreground flex items-center gap-2">
                Corregir Método de Pago
              </h3>
              <p className="text-xs text-foreground-muted">
                Ticket / Factura <span className="font-bold text-foreground">#{venta.id_venta}</span> • {venta.cliente?.nombre_completo || "Consumidor Final"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-foreground-muted hover:text-foreground transition-colors p-1 rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* ALERTA DE CAJA CERRADA (SI APLICA) */}
        {isCajaCerrada && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-2.5">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">Turno de Caja Cerrado</strong>
              La caja de esta venta ya fue cerrada y auditada. Por reglas contables y de auditoría, las ventas de turnos cerrados son inmutables.
            </div>
          </div>
        )}

        {/* MENSAJES DE ERROR / ÉXITO */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2 animate-in fade-in">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 size={16} className="shrink-0" />
            <span className="font-bold">{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto pr-1">
          {/* RESUMEN DE LA VENTA */}
          <div className="bg-slate-100 dark:bg-white/5 border border-[var(--surface-border)] rounded-xl p-3.5 flex items-center justify-between text-xs">
            <div>
              <span className="text-foreground-muted block text-[10px] uppercase font-bold tracking-wider">Total de Venta</span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                L. {Number(venta.total).toFixed(2)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-foreground-muted block text-[10px] uppercase font-bold tracking-wider">Método Actual</span>
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/20 text-xs uppercase">
                  {metodoActual}
                </span>
              </div>
              <ArrowRight size={16} className="text-foreground-muted shrink-0" />
              <div>
                <span className="text-foreground-muted block text-[10px] uppercase font-bold tracking-wider">Nuevo Método</span>
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-bold border border-cyan-500/20 text-xs uppercase">
                  {nuevoMetodo}
                </span>
              </div>
            </div>
          </div>

          {/* SELECTOR DE MÉTODO DE PAGO */}
          <div>
            <label className="block text-xs font-bold text-foreground mb-2 uppercase tracking-wider">
              Seleccione el Método Correcto *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {METODOS.map((m) => {
                const Icon = m.icon;
                const isSelected = nuevoMetodo === m.id;
                const isCurrent = metodoActual.toLowerCase() === m.id.toLowerCase();

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (!isCurrent) setNuevoMetodo(m.id as any);
                    }}
                    disabled={isCurrent || isCajaCerrada || loading}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between relative cursor-pointer ${
                      isSelected
                        ? "bg-cyan-500/10 border-cyan-500 ring-2 ring-cyan-500/30 text-foreground"
                        : isCurrent
                        ? "opacity-40 border-dashed border-[var(--surface-border)] bg-transparent cursor-not-allowed text-foreground-muted"
                        : "border-[var(--surface-border)] hover:border-cyan-500/50 hover:bg-white/5 text-foreground"
                    }`}
                  >
                    {isCurrent && (
                      <span className="absolute top-1.5 right-1.5 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded bg-foreground-muted/20 text-foreground-muted">
                        Actual
                      </span>
                    )}
                    <div className="flex items-center gap-2 mb-1.5">
                      <div className={`p-1.5 rounded-lg ${isSelected ? "bg-cyan-500 text-white" : "bg-white/10 text-foreground-muted"}`}>
                        <Icon size={16} />
                      </div>
                      <span className="font-bold text-xs">{m.label}</span>
                    </div>
                    <p className="text-[10px] text-foreground-muted leading-tight">
                      {m.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CAMPO ADICIONAL: REFERENCIA (ESPECIALMENTE PARA TRANSFERENCIAS) */}
          <div>
            <label className="block text-xs font-bold text-foreground mb-1">
              {nuevoMetodo === "Transferencia" ? "Banco / N° de Referencia (Recomendado)" : "Nota / Motivo de Corrección (Opcional)"}
            </label>
            <input
              type="text"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder={
                nuevoMetodo === "Transferencia"
                  ? "Ej: BAC Ref #948201 o Ficohsa"
                  : "Ej: Error de digitación del cajero"
              }
              disabled={isCajaCerrada || loading}
              className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-3.5 py-2.5 text-xs text-foreground placeholder:text-foreground-muted/50 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
            />
          </div>

          {/* AUTORIZACIÓN POR CONTRASEÑA / PIN */}
          <div>
            <label className="block text-xs font-bold text-foreground mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Lock size={13} className="text-amber-500" />
                Contraseña / PIN de Autorización *
              </span>
              <span className="text-[10px] text-foreground-muted font-normal">Firma requerida</span>
            </label>
            <input
              type="password"
              value={passwordFirma}
              onChange={(e) => setPasswordFirma(e.target.value)}
              placeholder="Ingrese su contraseña..."
              required
              disabled={isCajaCerrada || loading}
              className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-3.5 py-2.5 text-xs text-foreground placeholder:text-foreground-muted/50 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/50"
            />
          </div>

          {/* NOTA DE INTEGRIDAD CONTABLE */}
          <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 text-[11px] text-foreground-muted flex items-start gap-2">
            <ShieldCheck size={16} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong>Control Contable Automático:</strong> Esta acción reclasificará el importe de la venta en la caja activa (restando del efectivo y sumando a transferencias o viceversa) sin alterar inventario ni Kardex.
            </p>
          </div>

          {/* BOTONES DE ACCIÓN */}
          <div className="pt-3 flex justify-end gap-3 border-t border-[var(--surface-border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || isCajaCerrada || nuevoMetodo === metodoActual}
              className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>Actualizando...</span>
              ) : (
                <>
                  <ShieldCheck size={15} />
                  <span>Guardar Corrección</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
