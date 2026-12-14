"use client";

import React, { useState, useEffect } from "react";
import { Search, Plus, X, Phone, Mail, CreditCard, Save, Trash2, Edit2 } from "lucide-react";
import { createCliente, updateCliente, deleteClienteLogico, checkClienteExists } from "./actions";

const getAvatarColor = (name: string) => {
  if (!name) return "bg-[var(--surface-border)] shadow-[var(--surface-border)]";
  const firstLetter = name.charAt(0).toUpperCase();
  const colors: Record<string, string> = {
    A: "bg-rose-400 shadow-rose-400/50", B: "bg-blue-500 shadow-blue-500/50", C: "bg-green-500 shadow-green-500/50", D: "bg-yellow-500 shadow-yellow-500/50",
    E: "bg-emerald-500 shadow-emerald-500/50", F: "bg-indigo-500 shadow-indigo-500/50", G: "bg-purple-500 shadow-purple-500/50", H: "bg-pink-500 shadow-pink-500/50",
    I: "bg-rose-500 shadow-rose-500/50", J: "bg-cyan-500 shadow-cyan-500/50", K: "bg-teal-500 shadow-teal-500/50", L: "bg-lime-500 shadow-lime-500/50",
    M: "bg-amber-500 shadow-amber-500/50", N: "bg-orange-500 shadow-orange-500/50", O: "bg-fuchsia-500 shadow-fuchsia-500/50", P: "bg-violet-500 shadow-violet-500/50",
    Q: "bg-sky-500 shadow-sky-500/50", R: "bg-rose-500 shadow-rose-500/50", S: "bg-blue-600 shadow-blue-600/50", T: "bg-green-600 shadow-green-600/50",
    U: "bg-purple-600 shadow-purple-600/50", V: "bg-indigo-600 shadow-indigo-600/50", W: "bg-pink-600 shadow-pink-600/50", X: "bg-emerald-600 shadow-emerald-600/50",
    Y: "bg-yellow-600 shadow-yellow-600/50", Z: "bg-cyan-600 shadow-cyan-600/50",
  };
  return colors[firstLetter] || "bg-[var(--surface-border)] shadow-slate-500/50";
};

export default function ClientesClient({ clientesIniciales }: { clientesIniciales: any[] }) {
  const [clientes, setClientes] = useState(clientesIniciales);
  const [search, setSearch] = useState("");
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const [formData, setFormData] = useState({
    id_cliente: 0,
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

  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, cliente: any } | null>(null);

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      if (isPanelOpen) {
        const idToCheck = isEditing ? formData.id_cliente : undefined;
        
        const identityExists = await checkClienteExists("numero_identidad", formData.numero_identidad, idToCheck);
        const phoneExists = await checkClienteExists("telefono", formData.telefono, idToCheck);
        const emailExists = await checkClienteExists("correo", formData.correo, idToCheck);

        setErrors({
          numero_identidad: identityExists,
          telefono: phoneExists,
          correo: emailExists
        });
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [formData.numero_identidad, formData.telefono, formData.correo, isPanelOpen, isEditing, formData.id_cliente]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
  };

  const filteredClientes = clientes.filter(c => {
    const searchWords = search.trim().toLowerCase().split(' ').filter(w => w.length > 0);
    return searchWords.length === 0 || searchWords.every(word => 
      c.nombre.toLowerCase().includes(word) ||
      c.apellido.toLowerCase().includes(word) ||
      (c.numero_identidad && c.numero_identidad.toLowerCase().includes(word))
    );
  });

  const openPanelForCreate = () => {
    setFormData({ id_cliente: 0, numero_identidad: "", nombre: "", apellido: "", telefono: "", correo: "" });
    setErrors({ numero_identidad: false, telefono: false, correo: false });
    setIsEditing(false);
    setIsPanelOpen(true);
  };

  const openPanelForEdit = (cliente: any) => {
    setFormData({
      id_cliente: cliente.id_cliente,
      numero_identidad: cliente.numero_identidad || "",
      nombre: cliente.nombre,
      apellido: cliente.apellido,
      telefono: cliente.telefono?.startsWith('SN-') ? "" : (cliente.telefono === "N/A" ? "" : (cliente.telefono || "")),
      correo: cliente.correo?.startsWith('SN-') ? "" : (cliente.correo === "N/A" ? "" : (cliente.correo || ""))
    });
    setErrors({ numero_identidad: false, telefono: false, correo: false });
    setIsEditing(true);
    setIsPanelOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isEditing) {
        const res = await updateCliente(formData.id_cliente, formData);
        if (res.success) {
          setClientes(clientes.map(c => c.id_cliente === formData.id_cliente ? res.cliente : c));
          setIsPanelOpen(false);
        } else {
          alert(res.error);
        }
      } else {
        const res = await createCliente(formData);
        if (res.success) {
          setClientes([res.cliente, ...clientes]);
          setIsPanelOpen(false);
        } else {
          alert(res.error);
        }
      }
    } catch (error) {
      console.error(error);
    }
    setLoading(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Estás seguro de eliminar este cliente?")) return;
    const res = await deleteClienteLogico(id);
    if (res.success) {
      setClientes(clientes.filter(c => c.id_cliente !== id));
    } else {
      alert(res.error);
    }
  };

  const formatPhone = (phone: string, identity: string) => {
    if (!phone || phone === "N/A" || phone.startsWith("SN-") || (identity && phone === `SN-${identity}`)) {
      return "N/A";
    }
    if (phone.length === 8) return `${phone.slice(0, 4)}-${phone.slice(4)}`;
    return phone;
  };

  const formatIdentity = (id: string) => {
    if (!id || id === "N/A") return "Sin Identidad";
    if (id.length === 13) return `${id.slice(0, 4)}-${id.slice(4, 8)}-${id.slice(8)}`;
    return id;
  };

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

  const formatEmail = (email: string, identity: string) => {
    if (!email || email === "N/A" || email.startsWith("SN-")) {
      return "N/A";
    }
    return email;
  };

  return (
    <div className="h-[calc(100vh-64px)] bg-background text-foreground flex overflow-hidden">
      
      {/* Contenido Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Header y Buscador */}
        <div className="p-6 border-b border-surface-border bg-background/50 backdrop-blur-sm z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-amber-600">
              Directorio de Clientes
            </h1>
            <p className="text-foreground-muted text-sm mt-1">
              Gestión futurista y rápida de tu cartera de clientes
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" size={18} />
              <input 
                type="text" 
                placeholder="Buscar cliente..." 
                value={search}
                onChange={handleSearch}
                className="pl-10 pr-4 py-2 bg-surface/50 border border-surface-border rounded-xl focus:outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/50 transition-all text-foreground placeholder:text-foreground-muted w-full md:w-64"
              />
            </div>
            <button 
              onClick={openPanelForCreate}
              className="bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 text-white p-2 md:px-4 md:py-2 rounded-xl flex items-center gap-2 shadow-lg shadow-orange-500/20 transition-all active:scale-95"
            >
              <Plus size={20} />
              <span className="hidden md:inline font-medium">Nuevo Cliente</span>
            </button>
          </div>
        </div>

        {/* Grid de Clientes */}
        <div className="flex-1 p-6 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredClientes.map((cliente) => (
              <div 
                key={cliente.id_cliente}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, cliente });
                }}
                className="group relative bg-surface/40 hover:bg-[var(--surface-border)] border border-surface-border rounded-2xl p-5 transition-all duration-300 hover:shadow-xl hover:shadow-orange-500/5 hover:-translate-y-1 cursor-context-menu"
              >
                <div className="flex items-start gap-4">
                  {/* Avatar */}
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold text-white shadow-sm ${getAvatarColor(cliente.nombre)}`}>
                    {cliente.nombre.charAt(0).toUpperCase()}
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-semibold text-foreground truncate">
                      {cliente.nombre} {cliente.apellido}
                    </h3>
                    <div className="flex items-center gap-1.5 text-foreground-muted text-sm mt-1">
                      <CreditCard size={12} />
                      <span className="truncate">{formatIdentity(cliente.numero_identidad)}</span>
                    </div>
                  </div>
                </div>
                
                <div className="mt-4 pt-4 border-t border-surface-border space-y-2">
                  <div className="flex items-center gap-2 text-sm text-foreground-muted">
                    <Phone size={14} className="text-foreground-muted" />
                    <span className="truncate">{formatPhone(cliente.telefono, cliente.numero_identidad)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-foreground-muted">
                    <Mail size={14} className="text-foreground-muted" />
                    <span className="truncate">{formatEmail(cliente.correo, cliente.numero_identidad)}</span>
                  </div>
                </div>
                
                {/* Indicador sutil de click derecho */}
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-[10px] text-foreground-muted bg-background/80 px-2 py-1 rounded-full">Clic derecho para opciones</span>
                </div>
              </div>
            ))}
            
            {filteredClientes.length === 0 && (
              <div className="col-span-full py-20 text-center text-foreground-muted">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-surface/50 mb-4">
                  <Search size={24} />
                </div>
                <p className="text-lg">No se encontraron clientes</p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Menú Contextual Flotante (Click Derecho) */}
      {contextMenu && (
        <div 
          className="fixed z-50 bg-surface/90 backdrop-blur-md border border-surface-border shadow-2xl rounded-xl py-1 w-48 overflow-hidden"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-2 border-b border-surface-border mb-1">
            <p className="text-xs text-foreground-muted font-medium truncate">
              {contextMenu.cliente.nombre} {contextMenu.cliente.apellido}
            </p>
          </div>
          <button 
            onClick={() => { openPanelForEdit(contextMenu.cliente); setContextMenu(null); }}
            className="w-full text-left px-4 py-2 text-sm text-foreground hover:bg-orange-500/20 hover:text-orange-400 flex items-center gap-2 transition-colors"
          >
            <Edit2 size={16} /> Editar Cliente
          </button>
          <button 
            onClick={() => { handleDelete(contextMenu.cliente.id_cliente); setContextMenu(null); }}
            className="w-full text-left px-4 py-2 text-sm text-foreground hover:bg-rose-400/20 hover:text-red-400 flex items-center gap-2 transition-colors"
          >
            <Trash2 size={16} /> Eliminar
          </button>
        </div>
      )}

      {/* Panel Lateral Deslizante (Slide Panel) */}
      <div 
        className={`fixed inset-y-0 right-0 w-full md:w-96 bg-background border-l border-surface-border shadow-2xl transform transition-transform duration-300 ease-in-out z-40 flex flex-col ${isPanelOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        {/* Panel Header */}
        <div className="p-6 border-b border-surface-border flex items-center justify-between bg-surface/20">
          <h2 className="text-xl font-bold text-foreground">
            {isEditing ? "Editar Cliente" : "Nuevo Cliente"}
          </h2>
          <button 
            onClick={() => setIsPanelOpen(false)}
            className="p-2 hover:bg-[var(--surface-border)] rounded-full text-foreground-muted hover:text-foreground transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        
        {/* Panel Body */}
        <div className="flex-1 p-6 overflow-y-auto">
          <form id="cliente-form" onSubmit={handleSubmit} className="space-y-5">
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium text-foreground-muted">Número de Identidad</label>
                <button 
                  type="button"
                  onClick={() => setFormData({...formData, numero_identidad: `0000${Math.floor(Math.random() * 1000000000).toString().padStart(9, '0')}`})}
                  className="text-xs text-orange-400 hover:text-orange-300 transition-colors"
                >
                  Generar Genérica
                </button>
              </div>
              <input 
                type="text" 
                value={formatIdentityInput(formData.numero_identidad)}
                onChange={e => setFormData({...formData, numero_identidad: e.target.value.replace(/\D/g, '')})}
                maxLength={15}
                placeholder="Ej. 0801-1990-12345"
                className={`w-full px-4 py-2.5 bg-surface border rounded-xl focus:outline-none focus:ring-1 transition-colors ${errors.numero_identidad ? 'border-red-500 focus:border-red-500 focus:ring-red-500/50' : 'border-surface-border focus:border-orange-500/50 focus:ring-orange-500/50'} text-foreground`}
              />
              {errors.numero_identidad && <p className="text-red-500 text-xs mt-1">Esta identidad ya está registrada.</p>}
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground-muted mb-1">Nombre *</label>
                <input 
                  type="text" 
                  required
                  value={formData.nombre}
                  onChange={e => setFormData({...formData, nombre: e.target.value.toUpperCase()})}
                  className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-xl focus:outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/50 text-foreground transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground-muted mb-1">Apellido *</label>
                <input 
                  type="text" 
                  required
                  value={formData.apellido}
                  onChange={e => setFormData({...formData, apellido: e.target.value.toUpperCase()})}
                  className="w-full px-4 py-2.5 bg-surface border border-surface-border rounded-xl focus:outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/50 text-foreground transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground-muted mb-1">Teléfono (Opcional)</label>
              <input 
                type="text" 
                value={formatPhoneInput(formData.telefono)}
                onChange={e => setFormData({...formData, telefono: e.target.value.replace(/\D/g, '').slice(0, 8)})}
                maxLength={9}
                placeholder="Ej. 9988-7766"
                className={`w-full px-4 py-2.5 bg-surface border rounded-xl focus:outline-none focus:ring-1 transition-colors ${errors.telefono ? 'border-red-500 focus:border-red-500 focus:ring-red-500/50' : 'border-surface-border focus:border-orange-500/50 focus:ring-orange-500/50'} text-foreground`}
              />
              {errors.telefono && <p className="text-red-500 text-xs mt-1">Este teléfono ya está registrado.</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground-muted mb-1">Correo Electrónico (Opcional)</label>
              <input 
                type="email" 
                value={formData.correo}
                onChange={e => setFormData({...formData, correo: e.target.value.toUpperCase()})}
                placeholder="correo@ejemplo.com"
                className={`w-full px-4 py-2.5 bg-surface border rounded-xl focus:outline-none focus:ring-1 transition-colors ${errors.correo ? 'border-red-500 focus:border-red-500 focus:ring-red-500/50' : 'border-surface-border focus:border-orange-500/50 focus:ring-orange-500/50'} text-foreground`}
              />
              {errors.correo && <p className="text-red-500 text-xs mt-1">Este correo ya está registrado.</p>}
            </div>
          </form>
        </div>

        {/* Panel Footer */}
        <div className="p-6 border-t border-surface-border bg-background">
          <button 
            type="submit"
            form="cliente-form"
            disabled={loading || errors.numero_identidad || errors.telefono || errors.correo}
            className="w-full bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 text-white px-4 py-3 rounded-xl font-medium flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Save size={18} />
                {isEditing ? "Guardar Cambios" : "Guardar Cliente"}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Overlay oscuro cuando el panel está abierto */}
      {isPanelOpen && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30 transition-opacity"
          onClick={() => setIsPanelOpen(false)}
        />
      )}

    </div>
  );
}
