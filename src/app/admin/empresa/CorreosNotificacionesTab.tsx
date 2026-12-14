"use client";

import React, { useState, useEffect } from "react";
import { Mail, Plus, Edit2, Trash2, CheckCircle2, XCircle, ShieldCheck, FileSpreadsheet, AlertTriangle, X, Check, Info } from "lucide-react";
import { getCorreosConfig, guardarCorreoConfig, toggleEstadoCorreo, eliminarCorreoConfig } from "./correos-actions";

export default function CorreosNotificacionesTab() {
  const [correos, setCorreos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCorreo, setEditingCorreo] = useState<any | null>(null);

  // Form State
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [recibeCierre, setRecibeCierre] = useState(true);
  const [autorizaOtp, setAutorizaOtp] = useState(true);
  const [activo, setActivo] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const loadData = async () => {
    setLoading(true);
    const res = await getCorreosConfig();
    if (res.success && res.data) {
      setCorreos(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openNewModal = () => {
    setEditingCorreo(null);
    setNombre("");
    setEmail("");
    setRecibeCierre(true);
    setAutorizaOtp(true);
    setActivo(true);
    setErrorMsg("");
    setSuccessMsg("");
    setIsModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setEditingCorreo(item);
    setNombre(item.nombre || "");
    setEmail(item.email || "");
    setRecibeCierre(item.recibe_cierre_caja ?? true);
    setAutorizaOtp(item.autoriza_otp ?? true);
    setActivo(item.activo ?? true);
    setErrorMsg("");
    setSuccessMsg("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);

    const res = await guardarCorreoConfig({
      id_correo: editingCorreo?.id_correo,
      nombre,
      email,
      recibe_cierre_caja: recibeCierre,
      autoriza_otp: autorizaOtp,
      activo
    });

    if (res.success) {
      setIsModalOpen(false);
      loadData();
    } else {
      setErrorMsg(res.error || "Error al guardar el correo");
    }
    setSubmitting(false);
  };

  const handleToggle = async (id: number) => {
    const res = await toggleEstadoCorreo(id);
    if (res.success) {
      loadData();
    } else {
      alert(res.error || "No se pudo cambiar el estado");
    }
  };

  const handleDelete = async (id: number, correoStr: string) => {
    if (!confirm(`¿Eliminar definitivamente el correo "${correoStr}" de la lista autorizada?`)) return;
    const res = await eliminarCorreoConfig(id);
    if (res.success) {
      loadData();
    } else {
      alert(res.error || "No se pudo eliminar el correo");
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* HEADER DE LA SECCIÓN */}
      <div className="glass-panel p-6 rounded-2xl border border-[var(--surface-border)] flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-50/50 dark:bg-black/30">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Mail className="text-cyan-500" size={24} />
            <h2 className="text-xl font-black text-foreground">
              Correos para Notificaciones y Seguridad OTP
            </h2>
          </div>
          <p className="text-xs text-foreground-muted max-w-2xl leading-relaxed">
            Centraliza los correos de propietarios, administradores y auditores que recibirán códigos de verificación OTP (anulaciones, traslados) y los balances automáticos al cierre de caja.
          </p>
        </div>

        <button
          onClick={openNewModal}
          className="bg-cyan-600 hover:bg-cyan-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all hover:scale-105 shadow-md shadow-cyan-500/20 cursor-pointer shrink-0"
        >
          <Plus size={16} />
          Agregar Correo Destino
        </button>
      </div>

      {/* BANNER INFORMATIVO */}
      <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-xs text-foreground flex items-start gap-3">
        <Info size={18} className="text-cyan-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Configuración Multiusuario / Multicliente:</strong> Al vender o desplegar el sistema para un cliente nuevo, simplemente registra sus correos en esta tabla. El sistema leerá dinámicamente esta base de datos en todos los módulos sin requerir cambios en el código fuente.
        </p>
      </div>

      {/* TABLA DE CORREOS */}
      <div className="glass-panel rounded-2xl border border-[var(--surface-border)] overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-foreground-muted text-sm">
            Cargando correos autorizados...
          </div>
        ) : correos.length === 0 ? (
          <div className="p-12 text-center text-foreground-muted">
            <Mail size={48} className="mx-auto mb-3 opacity-20" />
            <p className="font-bold">No hay correos registrados todavía.</p>
            <p className="text-xs mt-1">Haz clic en &quot;Agregar Correo Destino&quot; para registrar el primero.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-900/60 uppercase tracking-wider text-foreground-muted border-b border-[var(--surface-border)] font-bold">
                <tr>
                  <th className="px-5 py-3.5">Destinatario</th>
                  <th className="px-5 py-3.5">Correo Electrónico</th>
                  <th className="px-5 py-3.5">Propósitos Asignados</th>
                  <th className="px-5 py-3.5 text-center">Estado</th>
                  <th className="px-5 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--surface-border)]">
                {correos.map((item) => (
                  <tr key={item.id_correo} className="hover:bg-white/5 transition-colors">
                    <td className="px-5 py-4 font-bold text-foreground">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-cyan-500/10 text-cyan-500 flex items-center justify-center font-black text-xs">
                          {item.nombre.charAt(0).toUpperCase()}
                        </div>
                        <span>{item.nombre}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 font-mono text-foreground-muted font-medium">
                      {item.email}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {item.autoriza_otp && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold border border-purple-500/20 text-[10px]">
                            <ShieldCheck size={12} />
                            Autoriza OTP
                          </span>
                        )}
                        {item.recibe_cierre_caja && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20 text-[10px]">
                            <FileSpreadsheet size={12} />
                            Cierre de Caja
                          </span>
                        )}
                        {!item.autoriza_otp && !item.recibe_cierre_caja && (
                          <span className="text-foreground-muted text-[10px]">Sin roles</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <button
                        onClick={() => handleToggle(item.id_correo)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                          item.activo
                            ? "bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20"
                            : "bg-red-500/10 text-red-400 hover:bg-red-500/20"
                        }`}
                        title="Haz clic para activar o desactivar"
                      >
                        {item.activo ? (
                          <>
                            <CheckCircle2 size={12} />
                            Activo
                          </>
                        ) : (
                          <>
                            <XCircle size={12} />
                            Inactivo
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-foreground-muted hover:text-cyan-500 hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                          title="Editar"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(item.id_correo, item.email)}
                          className="p-1.5 text-foreground-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL CREAR / EDITAR */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[var(--surface-border)]">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <Mail size={18} className="text-cyan-500" />
                {editingCorreo ? "Editar Correo Destino" : "Nuevo Correo Destino"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-foreground-muted hover:text-foreground p-1 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1 uppercase tracking-wider">
                  Nombre del Responsable *
                </label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej: Ever Chavez (Gerente General)"
                  required
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-3.5 py-2 text-xs text-foreground focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1 uppercase tracking-wider">
                  Correo Electrónico *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Ej: gerencia@empresa.com"
                  required
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-3.5 py-2 text-xs text-foreground focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 font-mono"
                />
              </div>

              <div className="pt-2 border-t border-[var(--surface-border)] space-y-3">
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider">
                  Roles y Notificaciones
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autorizaOtp}
                    onChange={(e) => setAutorizaOtp(e.target.checked)}
                    className="mt-0.5 rounded border-[var(--surface-border)] text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      Autorizar Códigos OTP
                    </span>
                    <span className="text-[11px] text-foreground-muted block">
                      Aparecerá como opción al autorizar anulaciones de facturas, traslados de inventario y acciones críticas.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recibeCierre}
                    onChange={(e) => setRecibeCierre(e.target.checked)}
                    className="mt-0.5 rounded border-[var(--surface-border)] text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      Recibir Cierres de Caja
                    </span>
                    <span className="text-[11px] text-foreground-muted block">
                      Recibirá el informe contable diario por correo con el desglose de efectivo, transferencias y ganancias.
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                    className="rounded border-[var(--surface-border)] text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-foreground">
                    Estado Activo
                  </span>
                </label>
              </div>

              <div className="pt-3 flex justify-end gap-2.5 border-t border-[var(--surface-border)]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-foreground-muted hover:text-foreground hover:bg-white/5 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-cyan-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Guardando..." : "Guardar Correo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
