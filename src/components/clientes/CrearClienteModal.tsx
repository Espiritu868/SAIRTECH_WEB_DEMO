"use client";

import React, { useState, useEffect } from "react";
import { X, User, Save, Phone, Mail, CreditCard, Sparkles, AlertCircle } from "lucide-react";
import { createCliente, checkClienteExists } from "@/app/clientes/actions";

interface CrearClienteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (cliente: {
    id_cliente: number;
    nombre: string;
    apellido: string;
    numero_identidad: string | null;
    telefono: string | null;
    correo: string | null;
  }) => void;
  colorScheme?: "emerald" | "orange" | "blue";
}

export default function CrearClienteModal({
  isOpen,
  onClose,
  onSuccess,
  colorScheme = "emerald"
}: CrearClienteModalProps) {
  const [formData, setFormData] = useState({
    numero_identidad: "",
    nombre: "",
    apellido: "",
    telefono: "",
    correo: ""
  });

  const [errors, setErrors] = useState({
    numero_identidad: false,
    telefono: false,
    correo: false
  });

  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  // Limpiar formulario al abrir
  useEffect(() => {
    if (isOpen) {
      setFormData({
        numero_identidad: "",
        nombre: "",
        apellido: "",
        telefono: "",
        correo: ""
      });
      setErrors({
        numero_identidad: false,
        telefono: false,
        correo: false
      });
      setServerError("");
      setLoading(false);
    }
  }, [isOpen]);

  // Validación debounce en tiempo real de duplicados
  useEffect(() => {
    if (!isOpen) return;

    const timeoutId = setTimeout(async () => {
      const rawIdentity = formData.numero_identidad.trim();
      const rawPhone = formData.telefono.trim();
      const rawEmail = formData.correo.trim();

      const identityExists = rawIdentity ? await checkClienteExists("numero_identidad", rawIdentity) : false;
      const phoneExists = rawPhone ? await checkClienteExists("telefono", rawPhone) : false;
      const emailExists = rawEmail ? await checkClienteExists("correo", rawEmail) : false;

      setErrors({
        numero_identidad: identityExists,
        telefono: phoneExists,
        correo: emailExists
      });
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [formData.numero_identidad, formData.telefono, formData.correo, isOpen]);

  if (!isOpen) return null;

  // Formateadores idénticos al panel de clientes
  const formatIdentityInput = (val: string) => {
    if (!val) return "";
    const raw = val.replace(/\D/g, '');
    if (raw.length <= 4) return raw;
    if (raw.length <= 8) return `${raw.slice(0, 4)}-${raw.slice(4)}`;
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 13)}`;
  };

  const formatPhoneInput = (val: string) => {
    if (!val) return "";
    const raw = val.replace(/\D/g, '');
    if (raw.length <= 4) return raw;
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  };

  const handleGenerarGenerica = () => {
    const randomSuffix = Math.floor(Math.random() * 1000000000).toString().padStart(9, '0');
    setFormData(prev => ({ ...prev, numero_identidad: `0000${randomSuffix}` }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nombre.trim() || !formData.apellido.trim()) {
      setServerError("Nombre y apellido son obligatorios.");
      return;
    }

    if (errors.numero_identidad || errors.telefono || errors.correo) {
      setServerError("Por favor corrige los campos duplicados o con error.");
      return;
    }

    setLoading(true);
    setServerError("");

    try {
      const res = await createCliente({
        numero_identidad: formData.numero_identidad.trim() || undefined,
        nombre: formData.nombre.trim(),
        apellido: formData.apellido.trim(),
        telefono: formData.telefono.trim() || undefined,
        correo: formData.correo.trim() || undefined
      });

      if (res.success && res.cliente) {
        onSuccess(res.cliente);
        onClose();
      } else {
        setServerError(res.error || "Error al crear el cliente");
      }
    } catch (err: any) {
      console.error("Error en submit crear cliente:", err);
      setServerError(err?.message || "Ocurrió un error inesperado al guardar el cliente.");
    } finally {
      setLoading(false);
    }
  };

  const accentColor = colorScheme === "emerald" 
    ? {
        borderFocus: "focus:border-emerald-500 focus:ring-emerald-500/30",
        btnGradient: "from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-500/25",
        iconColor: "text-emerald-500",
        badgeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      }
    : colorScheme === "orange"
    ? {
        borderFocus: "focus:border-orange-500 focus:ring-orange-500/30",
        btnGradient: "from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 shadow-orange-500/25",
        iconColor: "text-orange-500",
        badgeBg: "bg-orange-500/10 text-orange-600 dark:text-orange-400"
      }
    : {
        borderFocus: "focus:border-blue-500 focus:ring-blue-500/30",
        btnGradient: "from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 shadow-blue-500/25",
        iconColor: "text-blue-500",
        badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400"
      };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="glass-panel w-full max-w-lg rounded-3xl shadow-2xl border border-[var(--surface-border)] overflow-hidden flex flex-col bg-slate-900/95 text-slate-100 animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="p-5 px-6 border-b border-[var(--surface-border)] flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-2xl ${accentColor.badgeBg}`}>
              <User size={22} className={accentColor.iconColor} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                Nuevo Cliente
              </h2>
              <p className="text-xs text-foreground-muted">
                Registrar nuevo cliente en el sistema
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-slate-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* FORM BODY */}
        <form id="crear-cliente-pos-form" onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto max-h-[75vh]">
          {serverError && (
            <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 rounded-2xl flex items-center gap-2.5 text-xs text-rose-300 font-medium">
              <AlertCircle size={16} className="text-rose-400 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* NÚMERO DE IDENTIDAD */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider flex items-center gap-1.5">
                <CreditCard size={14} className="text-foreground-muted" />
                Número de Identidad
              </label>
              <button 
                type="button"
                onClick={handleGenerarGenerica}
                className="text-xs text-amber-400 hover:text-amber-300 transition-colors font-bold flex items-center gap-1 hover:underline"
              >
                <Sparkles size={12} /> Generar Genérica
              </button>
            </div>
            <input 
              type="text" 
              value={formatIdentityInput(formData.numero_identidad)}
              onChange={e => setFormData({ ...formData, numero_identidad: e.target.value.replace(/\D/g, '') })}
              maxLength={15}
              placeholder="0801-1990-12345"
              className={`w-full px-4 py-2.5 bg-slate-950/60 border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-1 transition-all ${
                errors.numero_identidad 
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/50' 
                  : `border-[var(--surface-border)] ${accentColor.borderFocus}`
              }`}
            />
            {errors.numero_identidad && (
              <p className="text-rose-400 text-xs mt-1 font-medium flex items-center gap-1">
                <AlertCircle size={12} /> Esta identidad ya está registrada en el sistema.
              </p>
            )}
          </div>

          {/* NOMBRE Y APELLIDO */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5">
                Nombre *
              </label>
              <input 
                type="text" 
                required
                value={formData.nombre}
                onChange={e => setFormData({ ...formData, nombre: e.target.value.toUpperCase() })}
                placeholder="Ej. JUAN"
                className={`w-full px-4 py-2.5 bg-slate-950/60 border border-[var(--surface-border)] rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-1 ${accentColor.borderFocus} transition-all`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5">
                Apellido *
              </label>
              <input 
                type="text" 
                required
                value={formData.apellido}
                onChange={e => setFormData({ ...formData, apellido: e.target.value.toUpperCase() })}
                placeholder="Ej. PÉREZ"
                className={`w-full px-4 py-2.5 bg-slate-950/60 border border-[var(--surface-border)] rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-1 ${accentColor.borderFocus} transition-all`}
              />
            </div>
          </div>

          {/* TELÉFONO */}
          <div>
            <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Phone size={14} className="text-foreground-muted" />
              Teléfono (Opcional)
            </label>
            <input 
              type="text" 
              value={formatPhoneInput(formData.telefono)}
              onChange={e => setFormData({ ...formData, telefono: e.target.value.replace(/\D/g, '').slice(0, 8) })}
              maxLength={9}
              placeholder="9988-7766"
              className={`w-full px-4 py-2.5 bg-slate-950/60 border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-1 transition-all ${
                errors.telefono 
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/50' 
                  : `border-[var(--surface-border)] ${accentColor.borderFocus}`
              }`}
            />
            {errors.telefono && (
              <p className="text-rose-400 text-xs mt-1 font-medium flex items-center gap-1">
                <AlertCircle size={12} /> Este teléfono ya está registrado en otro cliente.
              </p>
            )}
          </div>

          {/* CORREO ELECTRÓNICO */}
          <div>
            <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Mail size={14} className="text-foreground-muted" />
              Correo Electrónico (Opcional)
            </label>
            <input 
              type="email" 
              value={formData.correo}
              onChange={e => setFormData({ ...formData, correo: e.target.value.toUpperCase() })}
              placeholder="cliente@ejemplo.com"
              className={`w-full px-4 py-2.5 bg-slate-950/60 border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-1 transition-all ${
                errors.correo 
                  ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/50' 
                  : `border-[var(--surface-border)] ${accentColor.borderFocus}`
              }`}
            />
            {errors.correo && (
              <p className="text-rose-400 text-xs mt-1 font-medium flex items-center gap-1">
                <AlertCircle size={12} /> Este correo ya está registrado en otro cliente.
              </p>
            )}
          </div>
        </form>

        {/* FOOTER */}
        <div className="p-4 px-6 border-t border-[var(--surface-border)] bg-slate-950/40 flex items-center justify-end gap-3">
          <button 
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-foreground-muted hover:text-foreground hover:bg-slate-800 transition-colors"
          >
            Cancelar
          </button>
          <button 
            type="submit"
            form="crear-cliente-pos-form"
            disabled={loading || errors.numero_identidad || errors.telefono || errors.correo || !formData.nombre.trim() || !formData.apellido.trim()}
            className={`px-6 py-2.5 bg-gradient-to-r ${accentColor.btnGradient} text-white font-bold rounded-xl text-xs shadow-lg transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2`}
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Save size={15} />
            )}
            <span>{loading ? "Guardando..." : "Guardar y Asignar"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
