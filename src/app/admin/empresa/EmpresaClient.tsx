"use client";

import React, { useState } from "react";
import { Store, Plus, Edit2, MapPin, Phone, User, Building2, Globe, Camera, Mail, X, CheckCircle2, Archive, Activity, MonitorSmartphone, Link as LinkIcon, Trash2, AlertTriangle, KeyRound, ShieldCheck, Send, Receipt } from "lucide-react";
import { createTienda, updateTienda, toggleEstadoTienda } from "./actions";
import { registerDevice, getDevicesByStore, deactivateDevice } from "./device-actions";
import { useStore } from "@/context/StoreContext";
import CorreosNotificacionesTab from "./CorreosNotificacionesTab";

interface TiendaFormData {
  Nombre: string;
  nombre_etiqueta: string;
  Direccion: string;
  Telefono: string;
  propietario: string;
  rtn: string;
  telefono_secundario: string;
  correo_electronico: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  politicas_garantia: string;
}

export default function EmpresaClient({ initialTiendas }: { initialTiendas: any[] }) {
  const { deviceUUID, isDeviceBound, boundStoreName } = useStore();
  const [tiendas, setTiendas] = useState<any[]>(initialTiendas);
  const [activeMainTab, setActiveMainTab] = useState<'sucursales' | 'correos'>('sucursales');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTienda, setEditingTienda] = useState<any>(null);

  // Form State
  const [formData, setFormData] = useState<TiendaFormData>({
    Nombre: "",
    nombre_etiqueta: "",
    Direccion: "",
    Telefono: "",
    propietario: "",
    rtn: "",
    telefono_secundario: "",
    correo_electronico: "",
    facebook: "",
    instagram: "",
    tiktok: "",
    politicas_garantia: ""
  });

  // Device Modal State
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [selectedTiendaForDevices, setSelectedTiendaForDevices] = useState<any>(null);
  const [storeDevices, setStoreDevices] = useState<any[]>([]);
  const [newDeviceName, setNewDeviceName] = useState("");
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);

  // OTP Modal State
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [otpActionType, setOtpActionType] = useState<"ARCHIVE_STORE" | "REGISTER_DEVICE" | "DEACTIVATE_DEVICE" | null>(null);
  const [otpActionData, setOtpActionData] = useState<any>(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpHashData, setOtpHashData] = useState<{hash: string, timestamp: number} | null>(null);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [otpSuccess, setOtpSuccess] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState<string>("");

  const openDeviceModal = async (tienda: any) => {
    setSelectedTiendaForDevices(tienda);
    setIsDeviceModalOpen(true);
    setIsLoadingDevices(true);
    const res = await getDevicesByStore(tienda.IdTienda);
    if (res.success) {
      setStoreDevices(res.data || []);
    }
    setIsLoadingDevices(false);
  };

  const handleRegisterDevice = async () => {
    if (!newDeviceName) return alert("Ingresa un nombre para la computadora");
    if (!deviceUUID) return alert("No se pudo obtener la huella digital del dispositivo");
    
    setOtpActionType("REGISTER_DEVICE");
    setOtpActionData({ newDeviceName, deviceUUID, tienda: selectedTiendaForDevices });
    setOtpCode("");
    setOtpHashData(null);
    setOtpError("");
    setOtpSuccess(false);
    setIsOtpModalOpen(true);
    setIsDeviceModalOpen(false);
  };

  const handleDeactivateDevice = async (id: number) => {
    if (!confirm("¿Desvincular este dispositivo? Ya no podrá facturar automáticamente en esta sucursal.")) return;
    
    setOtpActionType("DEACTIVATE_DEVICE");
    setOtpActionData({ id });
    setOtpCode("");
    setOtpHashData(null);
    setOtpError("");
    setOtpSuccess(false);
    setIsOtpModalOpen(true);
    setIsDeviceModalOpen(false);
  };

  const openNewModal = () => {
    setEditingTienda(null);
    setFormData({
      Nombre: "", nombre_etiqueta: "", Direccion: "", Telefono: "", propietario: "", rtn: "",
      telefono_secundario: "", correo_electronico: "", facebook: "", instagram: "", tiktok: "",
      politicas_garantia: ""
    });
    setIsModalOpen(true);
  };

  const openEditModal = (tienda: any) => {
    setEditingTienda(tienda);
    setFormData({
      Nombre: tienda.Nombre || "",
      nombre_etiqueta: tienda.nombre_etiqueta || "",
      Direccion: tienda.Direccion || "",
      Telefono: tienda.Telefono || "",
      propietario: tienda.propietario || "",
      rtn: tienda.rtn || "",
      telefono_secundario: tienda.telefono_secundario || "",
      correo_electronico: tienda.correo_electronico || "",
      facebook: tienda.facebook || "",
      instagram: tienda.instagram || "",
      tiktok: tienda.tiktok || "",
      politicas_garantia: tienda.politicas_garantia || ""
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.Nombre) return alert("El nombre es requerido");
    
    setIsSubmitting(true);
    let res;
    
    if (editingTienda) {
      res = await updateTienda(editingTienda.IdTienda, formData);
    } else {
      res = await createTienda(formData);
    }
    
    setIsSubmitting(false);

    if (res.success && res.data) {
      if (formData.nombre_etiqueta) {
        localStorage.setItem("label_company_name", formData.nombre_etiqueta);
      }
      setIsModalOpen(false);
      // Update local state
      if (editingTienda) {
        setTiendas(prev => prev.map(t => t.IdTienda === editingTienda.IdTienda ? res.data : t));
      } else {
        setTiendas(prev => [...prev, res.data]);
      }
    } else {
      alert("Error: " + res.error);
    }
  };

  const handleToggleEstado = async (tienda: any) => {
    const isActivo = tienda.Estado === 'Activo';
    
    if (isActivo) {
      setOtpActionType("ARCHIVE_STORE");
      setOtpActionData(tienda);
      setOtpCode("");
      setOtpHashData(null);
      setOtpError("");
      setOtpSuccess(false);
      setIsOtpModalOpen(true);
    } else {
      if (!confirm("¿Deseas RESTAURAR esta sucursal? Volverá a aparecer en el sistema.")) return;
      const res = await toggleEstadoTienda(tienda.IdTienda, tienda.Estado);
      if (res.success && res.data) {
        setTiendas(prev => prev.map(t => t.IdTienda === tienda.IdTienda ? res.data : t));
      }
    }
  };

  const sendOtp = async () => {
    setOtpSending(true);
    setOtpError("");
    
    let actionDesc = "Acción Desconocida";
    let storeNameDesc = "";
    if (otpActionType === "ARCHIVE_STORE") {
      actionDesc = "Archivar Sucursal";
      storeNameDesc = otpActionData.Nombre;
    } else if (otpActionType === "REGISTER_DEVICE") {
      actionDesc = "Anclar Dispositivo: " + otpActionData.newDeviceName;
      storeNameDesc = otpActionData.tienda.Nombre;
    } else if (otpActionType === "DEACTIVATE_DEVICE") {
      actionDesc = "Desvincular Dispositivo";
      storeNameDesc = "Sucursal Actual";
    }

    try {
      const response = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: actionDesc, storeName: storeNameDesc })
      });
      const data = await response.json();
      if (data.success) {
        setOtpHashData({ hash: data.hash, timestamp: data.timestamp });
        if (data.sentTo) {
          setOtpSentTo(data.sentTo);
        }
      } else {
        setOtpError(data.error || "Error al enviar OTP");
      }
    } catch (err) {
      setOtpError("Error de conexión");
    }
    setOtpSending(false);
  };

  const verifyOtpAndExecute = async () => {
    if (!otpCode || otpCode.length !== 6 || !otpHashData) return;
    setOtpVerifying(true);
    setOtpError("");
    try {
      const response = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otpCode, hash: otpHashData.hash, timestamp: otpHashData.timestamp })
      });
      const data = await response.json();
      if (data.success) {
        setOtpSuccess(true);
        
        if (otpActionType === "ARCHIVE_STORE") {
          const res = await toggleEstadoTienda(otpActionData.IdTienda, otpActionData.Estado);
          if (res.success && res.data) {
            setTiendas(prev => prev.map(t => t.IdTienda === otpActionData.IdTienda ? res.data : t));
            setTimeout(() => setIsOtpModalOpen(false), 2000);
          } else {
            setOtpError(res.error || "Error al archivar la sucursal");
          }
        } else if (otpActionType === "REGISTER_DEVICE") {
          const res = await registerDevice(otpActionData.deviceUUID, otpActionData.newDeviceName, otpActionData.tienda.IdTienda);
          if (res.success) {
            setNewDeviceName("");
            setTimeout(() => {
                setIsOtpModalOpen(false);
                alert("¡Dispositivo anclado exitosamente! Recarga la página para aplicar los cambios de seguridad.");
                window.location.reload();
            }, 1000);
          } else {
            setOtpError(res.error || "Error al anclar");
          }
        } else if (otpActionType === "DEACTIVATE_DEVICE") {
          const res = await deactivateDevice(otpActionData.id);
          if (res.success) {
            setStoreDevices(prev => prev.filter(d => d.id_dispositivo !== otpActionData.id));
            setTimeout(() => {
                setIsOtpModalOpen(false);
                alert("¡Dispositivo desvinculado! Recarga la página para poder seleccionar una sucursal.");
                window.location.reload();
            }, 1000);
          } else {
            setOtpError(res.error || "Error al desvincular");
          }
        }
      } else {
        setOtpError(data.error || "Código incorrecto");
      }
    } catch (err) {
      setOtpError("Error de conexión");
    }
    setOtpVerifying(false);
  };

  return (
    <div className="p-8 max-w-7xl mx-auto animate-in fade-in zoom-in-95 duration-300">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
            <Building2 className="text-cyan-500" size={32} />
            Administración de Empresa
          </h1>
          <p className="text-foreground-muted mt-2">Gestiona las sucursales, información comercial y correos de seguridad.</p>
        </div>
      </div>

      {/* Selector de Pestañas Principales */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-[var(--surface-border)] pb-4 mb-8">
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900/80 p-1.5 rounded-2xl border border-[var(--surface-border)]">
          <button
            onClick={() => setActiveMainTab('sucursales')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
              activeMainTab === 'sucursales'
                ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/25'
                : 'text-foreground-muted hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
            }`}
          >
            <Store size={18} />
            Sucursales y Tiendas
          </button>
          <button
            onClick={() => setActiveMainTab('correos')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
              activeMainTab === 'correos'
                ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/25'
                : 'text-foreground-muted hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
            }`}
          >
            <Mail size={18} />
            Correos de Notificación y OTP
          </button>
        </div>

        {activeMainTab === 'sucursales' && (
          <button 
            onClick={openNewModal}
            className="bg-cyan-600 hover:bg-cyan-500 text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all hover:scale-105 hover:shadow-lg hover:shadow-cyan-500/25"
          >
            <Plus size={20} />
            Nueva Sucursal
          </button>
        )}
      </div>

      {activeMainTab === 'sucursales' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {tiendas.map(tienda => (
          <div key={tienda.IdTienda} className={`glass-panel p-6 rounded-2xl border ${tienda.Estado === 'Activo' ? 'border-[var(--surface-border)] hover:border-cyan-500/50' : 'border-red-500/30 opacity-75'} transition-colors relative overflow-hidden group`}>
            {/* Cabecera Card */}
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white ${tienda.Estado === 'Activo' ? 'bg-gradient-to-br from-cyan-500 to-blue-600' : 'bg-slate-500'}`}>
                  <Store size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                    {tienda.Nombre}
                  </h3>
                  <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${tienda.Estado === 'Activo' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                    {tienda.Estado === 'Activo' ? <Activity size={10}/> : <Archive size={10}/>}
                    {tienda.Estado}
                  </span>
                </div>
              </div>
              <button 
                onClick={() => openEditModal(tienda)}
                className="p-2 text-foreground-muted hover:text-cyan-500 hover:bg-cyan-500/10 rounded-lg transition-colors"
                title="Editar Información"
              >
                <Edit2 size={18} />
              </button>
            </div>

            {/* Detalles */}
            <div className="space-y-3 mt-6">
              <div className="flex items-start gap-3 text-sm text-foreground-muted">
                <MapPin size={16} className="mt-0.5 flex-shrink-0 text-cyan-500/70" />
                <span>{tienda.Direccion || "Sin dirección registrada"}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-foreground-muted">
                <Phone size={16} className="flex-shrink-0 text-cyan-500/70" />
                <span>{tienda.Telefono || "No registrado"} {tienda.telefono_secundario ? `/ ${tienda.telefono_secundario}` : ''}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-foreground-muted">
                <User size={16} className="flex-shrink-0 text-cyan-500/70" />
                <span>Propietario: {tienda.propietario || "No asignado"}</span>
              </div>
              {tienda.rtn && (
                <div className="flex items-center gap-3 text-sm text-foreground-muted">
                  <span className="font-mono text-xs bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded text-foreground">RTN: {tienda.rtn}</span>
                </div>
              )}
              {tienda.nombre_etiqueta && (
                <div className="flex items-center gap-3 text-sm text-foreground-muted">
                  <span className="font-mono text-xs bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 px-2 py-0.5 rounded font-bold">
                    Etiquetas: {tienda.nombre_etiqueta}
                  </span>
                </div>
              )}
            </div>

            {/* Redes y Contacto Extra */}
            <div className="mt-6 pt-4 border-t border-[var(--surface-border)] flex gap-3">
              {tienda.correo_electronico && <span title={tienda.correo_electronico} className="p-2 rounded-full bg-blue-500/10 text-blue-500"><Mail size={16}/></span>}
              {tienda.facebook && <span title={tienda.facebook} className="p-2 rounded-full bg-blue-600/10 text-blue-600"><Globe size={16}/></span>}
              {tienda.instagram && <span title={tienda.instagram} className="p-2 rounded-full bg-pink-500/10 text-pink-500"><Camera size={16}/></span>}
              {/* Note: Lucide doesn't have a tiktok icon by default, fallback to globe or link if needed, we'll use string for tiktok if exists */}
              {tienda.tiktok && <span title={tienda.tiktok} className="px-2 py-1 rounded-lg bg-black/10 dark:bg-white/10 text-xs font-bold flex items-center">TikTok</span>}
            </div>

            {/* Acciones Rápidas */}
            <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-cyan-500 to-blue-500 transform scale-x-0 group-hover:scale-x-100 transition-transform origin-left"></div>
            
            <div className="mt-6 flex justify-between items-center border-t border-[var(--surface-border)] pt-4">
               <button 
                  onClick={() => openDeviceModal(tienda)}
                  className="text-xs font-bold flex items-center gap-1 text-cyan-500 hover:text-cyan-400"
               >
                 <MonitorSmartphone size={14}/> Dispositivos
               </button>
               <button 
                  onClick={() => handleToggleEstado(tienda)}
                  className={`text-xs font-bold underline ${tienda.Estado === 'Activo' ? 'text-red-400 hover:text-red-500' : 'text-emerald-400 hover:text-emerald-500'}`}
               >
                 {tienda.Estado === 'Activo' ? 'Archivar Sucursal' : 'Restaurar Sucursal'}
               </button>
            </div>
          </div>
        ))}
      </div>
      ) : (
        <CorreosNotificacionesTab />
      )}

      {/* MODAL FORMULARIO */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-3xl flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden max-h-[90vh]">
            <div className="p-5 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Store className="text-cyan-500" />
                {editingTienda ? 'Editar Sucursal' : 'Nueva Sucursal'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-foreground-muted hover:text-foreground transition-colors p-1"><X size={24}/></button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              <form id="tiendaForm" onSubmit={handleSubmit} className="space-y-6">
                
                {/* Info Principal */}
                <div>
                  <h3 className="text-sm font-bold text-cyan-500 uppercase tracking-wider mb-4 border-b border-[var(--surface-border)] pb-2">Información Principal</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Nombre de Sucursal *</label>
                      <input required type="text" value={formData.Nombre} onChange={e => setFormData({...formData, Nombre: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="Ej: SairTech Centro" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Nombre de Empresa para Etiquetas</label>
                      <input type="text" maxLength={50} value={formData.nombre_etiqueta} onChange={e => setFormData({...formData, nombre_etiqueta: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="Ej: SAIRTECH" />
                      <p className="text-[11px] text-foreground-muted mt-1">Nombre corto que aparecerá únicamente en el encabezado de los stickers de código de barras. Ej: SAIRTECH. No afecta a los recibos.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">RTN Comercial</label>
                      <input type="text" value={formData.rtn} onChange={e => setFormData({...formData, rtn: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="0000-0000-000000" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Nombre del Propietario</label>
                      <input type="text" value={formData.propietario} onChange={e => setFormData({...formData, propietario: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="Ej: Sair Pérez" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Correo Electrónico</label>
                      <input type="email" value={formData.correo_electronico} onChange={e => setFormData({...formData, correo_electronico: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="contacto@sairtech.hn" />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Dirección Física</label>
                      <input type="text" value={formData.Direccion} onChange={e => setFormData({...formData, Direccion: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="Ej: 3ra Avenida, Plaza Central..." />
                    </div>
                  </div>
                </div>

                {/* Telefonos */}
                <div>
                  <h3 className="text-sm font-bold text-cyan-500 uppercase tracking-wider mb-4 border-b border-[var(--surface-border)] pb-2">Teléfonos de Contacto</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Teléfono Principal</label>
                      <input type="text" value={formData.Telefono} onChange={e => setFormData({...formData, Telefono: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="Ej: +504 9999-9999" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">Teléfono Secundario</label>
                      <input type="text" value={formData.telefono_secundario} onChange={e => setFormData({...formData, telefono_secundario: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="Opcional" />
                    </div>
                  </div>
                </div>

                {/* Redes Sociales */}
                <div>
                  <h3 className="text-sm font-bold text-cyan-500 uppercase tracking-wider mb-4 border-b border-[var(--surface-border)] pb-2">Redes Sociales</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1 flex items-center gap-1"><Globe size={14}/> Facebook</label>
                      <input type="text" value={formData.facebook} onChange={e => setFormData({...formData, facebook: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="@Usuario" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1 flex items-center gap-1"><Camera size={14}/> Instagram</label>
                      <input type="text" value={formData.instagram} onChange={e => setFormData({...formData, instagram: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="@Usuario" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground-muted mb-1">TikTok</label>
                      <input type="text" value={formData.tiktok} onChange={e => setFormData({...formData, tiktok: e.target.value})} className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500" placeholder="@Usuario" />
                    </div>
                  </div>
                </div>

                {/* Configuracin de Tickets */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-cyan-500 border-b border-[var(--surface-border)] pb-2">
                    <Receipt size={18} />
                    <h4 className="font-bold">Configuración de Tickets</h4>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground-muted mb-1">Políticas de Garantía</label>
                    <textarea 
                      value={formData.politicas_garantia} 
                      onChange={e => setFormData({...formData, politicas_garantia: e.target.value})} 
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-cyan-500 min-h-[80px]" 
                      placeholder="Ej. Conserve este ticket. La garantía no aplica por daños físicos, humedad, etc."
                    />
                  </div>
                </div>

              </form>
            </div>

            <div className="p-5 border-t border-[var(--surface-border)] bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3">
              <button 
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-2.5 rounded-xl font-bold text-foreground-muted hover:text-foreground hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button 
                form="tiendaForm"
                type="submit"
                disabled={isSubmitting}
                className="bg-cyan-600 hover:bg-cyan-500 disabled:bg-cyan-800 text-white px-8 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg shadow-cyan-500/20"
              >
                {isSubmitting ? 'Guardando...' : (editingTienda ? 'Actualizar Sucursal' : 'Crear Sucursal')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DISPOSITIVOS */}
      {isDeviceModalOpen && selectedTiendaForDevices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden max-h-[90vh]">
            <div className="p-5 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <MonitorSmartphone className="text-cyan-500" />
                Dispositivos Anclados a {selectedTiendaForDevices.Nombre}
              </h2>
              <button onClick={() => setIsDeviceModalOpen(false)} className="text-foreground-muted hover:text-foreground transition-colors p-1"><X size={24}/></button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6">
              
              {/* Registrar este dispositivo */}
              <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-xl p-5">
                <h3 className="font-bold text-cyan-500 flex items-center gap-2 mb-2">
                  <MonitorSmartphone size={18}/> Este Dispositivo ({deviceUUID?.substring(0,15)}...)
                </h3>
                
                {isDeviceBound && boundStoreName === selectedTiendaForDevices.Nombre ? (
                  <div className="text-emerald-500 text-sm font-bold flex items-center gap-2">
                    <CheckCircle2 size={16}/> Esta computadora ya está anclada permanentemente a esta sucursal.
                  </div>
                ) : isDeviceBound ? (
                  <div className="text-amber-500 text-sm">
                    Esta computadora está anclada a <b>{boundStoreName}</b>. Debes desvincularla allá primero para moverla aquí.
                  </div>
                ) : (
                  <div>
                    <p className="text-sm text-foreground-muted mb-4">
                      Anclar esta computadora físicamente obligará a cualquier usuario a facturar bajo el inventario de esta sucursal.
                    </p>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        value={newDeviceName}
                        onChange={e => setNewDeviceName(e.target.value)}
                        placeholder="Ej: Caja Principal 1" 
                        className="flex-1 bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:border-cyan-500"
                      />
                      <button 
                        onClick={handleRegisterDevice}
                        disabled={isLoadingDevices}
                        className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <LinkIcon size={16}/> Anclar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Lista de dispositivos */}
              <div>
                <h3 className="text-sm font-bold text-foreground-muted uppercase tracking-wider mb-4 border-b border-[var(--surface-border)] pb-2">Equipos Registrados</h3>
                {isLoadingDevices ? (
                  <div className="text-center text-foreground-muted py-4">Cargando...</div>
                ) : storeDevices.length === 0 ? (
                  <div className="text-center text-foreground-muted py-8 bg-slate-50 dark:bg-slate-900/30 rounded-xl border border-[var(--surface-border)] border-dashed">
                    No hay computadoras ancladas a esta sucursal.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {storeDevices.map(dev => (
                      <div key={dev.id_dispositivo} className="flex justify-between items-center p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-[var(--surface-border)]">
                        <div>
                          <div className="font-bold flex items-center gap-2">
                            {dev.nombre} 
                            {dev.uuid === deviceUUID && <span className="bg-cyan-500 text-white text-[10px] px-2 py-0.5 rounded-full uppercase">Este Equipo</span>}
                          </div>
                          <div className="text-xs text-foreground-muted font-mono">{dev.uuid}</div>
                        </div>
                        <button 
                          onClick={() => handleDeactivateDevice(dev.id_dispositivo)}
                          className="text-red-400 hover:text-red-500 p-2 hover:bg-red-500/10 rounded-lg transition-colors"
                          title="Desvincular Computadora"
                        >
                          <Trash2 size={18}/>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {/* MODAL SEGURIDAD OTP - ARCHIVAR */}
      {isOtpModalOpen && otpActionData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in">
          <div className="glass-panel w-full max-w-md flex flex-col rounded-3xl shadow-[0_0_50px_rgba(239,68,68,0.15)] border border-red-500/20 overflow-hidden">
            
            {/* Header */}
            <div className="p-6 text-center border-b border-[var(--surface-border)] relative">
              <button 
                onClick={() => setIsOtpModalOpen(false)} 
                className="absolute top-4 right-4 text-foreground-muted hover:text-foreground transition-colors p-1 bg-[var(--surface-border)]/50 rounded-full"
              >
                <X size={20}/>
              </button>
              
              <div className="w-16 h-16 mx-auto bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(239,68,68,0.2)]">
                <AlertTriangle size={32} />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-1">
                {otpActionType === 'ARCHIVE_STORE' ? 'Archivar Sucursal' : 
                 otpActionType === 'REGISTER_DEVICE' ? 'Anclar Dispositivo' : 
                 'Desvincular Dispositivo'}
              </h2>
              <p className="text-sm text-foreground-muted">Acción crítica requerida para: <strong className="text-foreground">
                {otpActionType === 'ARCHIVE_STORE' ? otpActionData?.Nombre : 
                 otpActionType === 'REGISTER_DEVICE' ? otpActionData?.tienda?.Nombre : 
                 'Sucursal Actual'}
              </strong></p>
            </div>
            
            {/* Body */}
            <div className="p-6">
              
              {otpSuccess ? (
                <div className="text-center py-6 animate-in zoom-in duration-300">
                  <div className="w-16 h-16 mx-auto bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mb-4">
                    <ShieldCheck size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-emerald-500 mb-2">¡Autorizado y Ejecutado!</h3>
                  <p className="text-sm text-foreground-muted">La acción de seguridad ha sido confirmada exitosamente.</p>
                </div>
              ) : (
                <>
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 mb-6">
                    <p className="text-xs text-amber-500 font-medium">
                      Por seguridad, requerimos confirmar tu identidad mediante un código OTP enviado a tu correo maestro para realizar esta acción.
                    </p>
                  </div>

                  {!otpHashData ? (
                    <div className="text-center">
                      <p className="text-sm text-foreground-muted mb-4">
                        Se enviará un código de 6 dígitos a los correos autorizados por la administración:
                        <br/>
                        <strong className="text-foreground text-xs block mt-1">
                          {otpSentTo || 'Correos de seguridad configurados'}
                        </strong>
                      </p>
                      <button 
                        onClick={sendOtp}
                        disabled={otpSending}
                        className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-600/20"
                      >
                        {otpSending ? 'Generando Código...' : <><Send size={18} /> Enviar Código de Seguridad</>}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5 animate-in slide-in-from-right-4 duration-300">
                      <div className="text-center">
                        <p className="text-sm font-medium text-emerald-500 mb-1 flex justify-center items-center gap-1">
                          <CheckCircle2 size={16} /> Código enviado exitosamente
                        </p>
                        <p className="text-xs text-foreground-muted">
                          {otpSentTo ? `Enviado a: ${otpSentTo}` : 'Ingresa los 6 dígitos a continuación.'}
                        </p>
                      </div>
                      
                      <div className="relative">
                        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                          <KeyRound size={20} className="text-foreground-muted" />
                        </div>
                        <input 
                          type="text" 
                          maxLength={6}
                          placeholder="000000"
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-12 pr-4 py-4 text-center text-3xl tracking-[0.5em] font-bold text-white focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-colors"
                        />
                      </div>

                      {otpError && (
                        <p className="text-red-500 text-xs text-center font-bold animate-pulse">{otpError}</p>
                      )}

                      <button 
                        onClick={verifyOtpAndExecute}
                        disabled={otpCode.length !== 6 || otpVerifying}
                        className="w-full bg-red-600 hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-400 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-red-600/20"
                      >
                        {otpVerifying ? 'Verificando...' : <><ShieldCheck size={18} /> Verificar Código y Confirmar</>}
                      </button>
                      
                      <button 
                        onClick={sendOtp}
                        disabled={otpSending}
                        className="w-full text-xs text-foreground-muted hover:text-foreground underline transition-colors"
                      >
                        {otpSending ? 'Reenviando...' : 'No recibí el código. Reenviar.'}
                      </button>
                    </div>
                  )}
                  
                  {otpError && !otpHashData && (
                    <p className="mt-4 text-red-500 text-xs text-center font-bold">{otpError}</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
