"use client";

import React, { useState, useEffect } from "react";
import { Search, Save, X, Trash2, Building2, User, Phone, Package, MapPin, RefreshCw } from "lucide-react";
import { getProveedores, saveProveedor, deleteProveedor } from "./actions";

export default function ProveedoresClient() {
  const [proveedores, setProveedores] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Selected Provider ID for editing
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    empresa: "",
    nombre_contacto: "",
    telefono: "",
    tipo_repuestos: "",
    direccion: ""
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const loadProveedores = async () => {
    setLoading(true);
    const res = await getProveedores(searchTerm);
    if (res.success && res.data) {
      setProveedores(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProveedores();
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleSelect = (prov: any) => {
    setSelectedId(prov.id_proveedor);
    setFormData({
      empresa: prov.empresa || "",
      nombre_contacto: prov.nombre_contacto || "",
      telefono: prov.telefono || "",
      tipo_repuestos: prov.tipo_repuestos || "",
      direccion: prov.direccion || ""
    });
    setErrorMsg("");
  };

  const handleClear = () => {
    setSelectedId(null);
    setFormData({
      empresa: "",
      nombre_contacto: "",
      telefono: "",
      tipo_repuestos: "",
      direccion: ""
    });
    setErrorMsg("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.empresa.trim()) {
      setErrorMsg("El Nombre de la Empresa es obligatorio.");
      return;
    }
    
    // Only numbers in phone
    if (formData.telefono && /[^0-9]/.test(formData.telefono)) {
      setErrorMsg("El Teléfono solo debe contener números.");
      return;
    }

    setSaving(true);
    setErrorMsg("");
    const res = await saveProveedor({
      id_proveedor: selectedId || undefined,
      ...formData
    });

    setSaving(false);
    if (res.success) {
      handleClear();
      loadProveedores();
    } else {
      setErrorMsg(res.error || "Error al guardar el proveedor.");
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    if (!confirm("¿Está seguro de que desea eliminar este proveedor?")) return;
    
    const res = await deleteProveedor(selectedId);
    if (res.success) {
      handleClear();
      loadProveedores();
    } else {
      alert("Error al eliminar: " + res.error);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-140px)] animate-in fade-in zoom-in duration-500">
      
      {/* PANEL IZQUIERDO: FORMULARIO */}
      <div className="w-full lg:w-[35%] relative group/panel flex flex-col">
        <div className="absolute -inset-0.5 bg-gradient-to-b from-primary/20 to-transparent rounded-3xl blur opacity-0 group-hover/panel:opacity-100 transition duration-1000"></div>
        <div className="relative h-full flex flex-col glass-panel border border-[var(--surface-border)] rounded-2xl bg-slate-50 dark:bg-black/40 backdrop-blur-2xl shadow-2xl overflow-hidden">
          
          <div className="bg-slate-200/50 dark:bg-slate-800/50 p-4 border-b border-[var(--surface-border)]">
            <h2 className="text-lg font-bold text-gradient uppercase tracking-wider flex items-center gap-2">
              <Building2 size={20} className="text-primary" />
              {selectedId ? "Editar Proveedor" : "Nuevo Proveedor"}
            </h2>
          </div>

          <form onSubmit={handleSave} className="p-6 flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-4">
            
            {errorMsg && (
              <div className="bg-red-500/20 border border-red-500/50 text-red-700 dark:text-red-200 p-3 rounded-lg text-sm text-center">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                <Building2 size={14} /> Nombre de la Empresa (*)
              </label>
              <input
                type="text"
                value={formData.empresa}
                onChange={(e) => setFormData({ ...formData, empresa: e.target.value.toUpperCase() })}
                className="w-full px-4 py-3 bg-white/50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all uppercase"
                placeholder="EJ. HONDUMEDIA"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                <User size={14} /> Nombre del Contacto
              </label>
              <input
                type="text"
                value={formData.nombre_contacto}
                onChange={(e) => setFormData({ ...formData, nombre_contacto: e.target.value.toUpperCase() })}
                className="w-full px-4 py-3 bg-white/50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all uppercase"
                placeholder="EJ. BRYAN CASTILLO"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                <Phone size={14} /> Teléfono / WhatsApp
              </label>
              <input
                type="text"
                value={formData.telefono}
                onChange={(e) => setFormData({ ...formData, telefono: e.target.value.replace(/[^0-9]/g, '') })}
                className="w-full px-4 py-3 bg-white/50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all font-mono"
                placeholder="98720857"
              />
              <p className="text-[10px] text-foreground-muted mt-1 ml-1">* Solo se permiten números</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                <Package size={14} /> Tipo de Repuestos
              </label>
              <input
                type="text"
                value={formData.tipo_repuestos}
                onChange={(e) => setFormData({ ...formData, tipo_repuestos: e.target.value.toUpperCase() })}
                className="w-full px-4 py-3 bg-white/50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all uppercase"
                placeholder="EJ. PANTALLAS LCD, VARIADO"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2 flex items-center gap-2">
                <MapPin size={14} /> Dirección
              </label>
              <textarea
                value={formData.direccion}
                onChange={(e) => setFormData({ ...formData, direccion: e.target.value.toUpperCase() })}
                className="w-full px-4 py-3 bg-white/50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all uppercase resize-none h-24"
                placeholder="SAN PEDRO SULA..."
              />
            </div>

          </form>

          <div className="p-4 bg-slate-200/50 dark:bg-slate-800/50 border-t border-[var(--surface-border)] flex gap-3">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white py-3 rounded-xl font-bold uppercase tracking-wider transition-all shadow-lg hover:shadow-emerald-500/25 active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-70"
            >
              <Save size={18} />
              {saving ? "Guardando..." : "Guardar"}
            </button>
            <button
              onClick={handleClear}
              type="button"
              className="px-6 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600 text-slate-800 dark:text-white py-3 rounded-xl font-bold uppercase tracking-wider transition-all active:scale-[0.98] flex items-center justify-center gap-2"
            >
              <X size={18} />
              {selectedId ? "Cancelar" : "Limpiar"}
            </button>
          </div>
        </div>
      </div>

      {/* PANEL DERECHO: LISTA */}
      <div className="w-full lg:w-[65%] relative group/panel flex flex-col">
        <div className="absolute -inset-0.5 bg-gradient-to-b from-blue-500/20 to-transparent rounded-3xl blur opacity-0 group-hover/panel:opacity-100 transition duration-1000"></div>
        <div className="relative h-full flex flex-col glass-panel border border-[var(--surface-border)] rounded-2xl bg-slate-50 dark:bg-black/40 backdrop-blur-2xl shadow-2xl overflow-hidden">
          
          <div className="bg-slate-200/50 dark:bg-slate-800/50 p-4 border-b border-[var(--surface-border)] flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="relative w-full sm:w-96">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search size={18} className="text-[var(--foreground-muted)]" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar Empresa / Contacto..."
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-inner text-sm uppercase"
              />
            </div>
            
            <button 
              onClick={loadProveedores}
              className="p-2.5 bg-white dark:bg-slate-800 border border-[var(--surface-border)] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shadow-sm text-[var(--foreground-muted)] hover:text-primary shrink-0"
              title="Recargar Lista"
            >
              <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          <div className="flex-1 overflow-auto custom-scrollbar p-0">
            <table className="w-full text-sm text-left">
              <thead className="text-[10px] text-foreground-muted uppercase tracking-wider bg-slate-100 dark:bg-slate-800/50 sticky top-0 z-10 shadow-sm backdrop-blur-md">
                <tr>
                  <th className="px-6 py-4 font-black">ID</th>
                  <th className="px-6 py-4 font-black">Empresa</th>
                  <th className="px-6 py-4 font-black">Contacto</th>
                  <th className="px-6 py-4 font-black">Teléfono</th>
                  <th className="px-6 py-4 font-black">Repuestos</th>
                  <th className="px-6 py-4 font-black">Dirección</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--surface-border)]">
                {loading && proveedores.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-foreground-muted">
                      <RefreshCw size={24} className="animate-spin mx-auto mb-2 opacity-50" />
                      Cargando proveedores...
                    </td>
                  </tr>
                ) : proveedores.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-foreground-muted">
                      No se encontraron proveedores.
                    </td>
                  </tr>
                ) : (
                  proveedores.map((prov) => (
                    <tr 
                      key={prov.id_proveedor}
                      onClick={() => handleSelect(prov)}
                      className={`hover:bg-slate-100/50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group ${
                        selectedId === prov.id_proveedor ? 'bg-primary/10 dark:bg-primary/20' : ''
                      }`}
                    >
                      <td className="px-6 py-4 font-mono font-bold text-foreground-muted whitespace-nowrap">
                        {prov.id_proveedor}
                      </td>
                      <td className="px-6 py-4 font-bold text-foreground whitespace-nowrap">
                        {prov.empresa}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {prov.nombre_contacto || '-'}
                      </td>
                      <td className="px-6 py-4 font-mono whitespace-nowrap">
                        {prov.telefono || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-block px-2 py-1 bg-slate-200 dark:bg-slate-700 rounded-md text-[10px] font-bold">
                          {prov.tipo_repuestos || '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap truncate max-w-[200px]" title={prov.direccion || ''}>
                        {prov.direccion || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-200/50 dark:bg-slate-800/50 border-t border-[var(--surface-border)] flex justify-end">
            <button
              onClick={handleDelete}
              disabled={!selectedId}
              className="bg-red-500 hover:bg-red-600 text-white px-6 py-2.5 rounded-xl font-bold uppercase tracking-wider transition-all shadow-lg hover:shadow-red-500/25 active:scale-[0.98] disabled:opacity-50 flex items-center gap-2"
            >
              <Trash2 size={16} />
              Eliminar Proveedor
            </button>
          </div>

        </div>
      </div>
      
    </div>
  );
}
