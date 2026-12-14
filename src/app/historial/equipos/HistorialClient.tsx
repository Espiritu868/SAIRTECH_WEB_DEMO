"use client";

import React, { useState, useEffect } from "react";
import { Search, MonitorSmartphone, Calendar, User, Wrench, Lock, CheckCircle, Trash2, Printer, Edit, RefreshCw, ChevronRight, FileText, Activity, Tag } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { getHistorialEquipos, updateOrdenReparacion } from "./actions";
import Sticker from "@/components/ui/Sticker";
import { getPrintSettings, printLabelSilent, printHTMLSilent, printHTMLBrowserClean, PrintSettings, generatePDF } from "@/lib/PrintService";
import TicketReceipt from "@/components/ui/TicketReceipt";
import PatternVisualizer from "@/components/ui/PatternVisualizer";

export default function HistorialClient() {
  const { activeStoreId } = useStore();
  
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState("todos");
  const [printSettings, setPrintSettings] = useState<PrintSettings>(getPrintSettings());
  const [storeInfo, setStoreInfo] = useState<any>(null);
  const [usuariosList, setUsuariosList] = useState<any[]>([]);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // EDIT MODAL
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editData, setEditData] = useState({ 
    problema: '', 
    trabajo: '', 
    costo: '', 
    password: '', 
    estado: '', 
    clave: '', 
    eliminado: false,
    id_usuario_recibe: null as number | null
  });

  const loadHistorial = async () => {
    if (!activeStoreId) return;
    setLoading(true);
    const res = await getHistorialEquipos(Number(activeStoreId), searchTerm, filter);
    if (res.success && res.data) {
      setOrders(res.data as any[]);
      if ((res as any).tienda) setStoreInfo((res as any).tienda);
      if ((res as any).usuarios) setUsuariosList((res as any).usuarios);
      if (selectedOrder) {
        const updatedSelected = res.data.find((o: any) => o.id_orden === selectedOrder.id_orden);
        setSelectedOrder(updatedSelected || null);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadHistorial();
  }, [activeStoreId, filter]);

  const handlePrint = async () => {
    if (!selectedOrder) return;
    setIsReceiptModalOpen(true);
  };

  const openEditModal = () => {
    if (!selectedOrder) return;
    setEditData({
      problema: selectedOrder.problema_reportado || '',
      trabajo: selectedOrder.trabajo_realizado || '',
      costo: selectedOrder.costo.toString(),
      password: '',
      estado: selectedOrder.estado || 'Recibido',
      clave: selectedOrder.seguridad_dispositivo || '',
      eliminado: selectedOrder.eliminado || false,
      id_usuario_recibe: selectedOrder.id_usuario_recibe || null
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedOrder || !editData.password) return alert("Contraseña requerida");
    if (Number(editData.costo) < 0) return alert("Error: El costo JAMÁS debe ser menor a 0.");
    
    setIsSaving(true);
    
    const res = await updateOrdenReparacion({
      id_orden: selectedOrder.id_orden,
      problema_reportado: editData.problema,
      trabajo_realizado: editData.trabajo,
      costo: Number(editData.costo),
      estado: editData.estado,
      clave: editData.clave,
      eliminado: editData.eliminado,
      password_validacion: editData.password,
      id_usuario_recibe: editData.id_usuario_recibe
    });
    
    setIsSaving(false);
    
    if (res.success) {
      alert("Orden actualizada correctamente.");
      setIsEditModalOpen(false);
      loadHistorial();
    } else {
      alert(res.error);
    }
  };

  const handlePrintLabel = async () => {
    if (!selectedOrder) return;
    const settings = getPrintSettings();
    if (!settings.stickerPrinter) {
      alert("No has configurado una impresora de etiquetas en Configuración.");
      return;
    }
    
    const props = {
      type: 'taller' as const,
      orderNumber: selectedOrder.id_orden.toString(),
      clientName: selectedOrder.cliente?.nombre_completo,
      device: `${selectedOrder.equipo?.marca} ${selectedOrder.equipo?.modelo}`,
      technician: selectedOrder.usuario_recibe || selectedOrder.usuario_entrega || "N/A",
      password: selectedOrder.seguridad_dispositivo || "N/A",
      problemDescription: selectedOrder.problema_reportado,
      barcodeValue: "",
      description: ""
    };
    
    const success = await printLabelSilent(settings.stickerPrinter, props, 1);
    if (!success) {
      alert("Error al imprimir la etiqueta térmica.");
    }
  };

  return (
    <div className="flex flex-col h-auto overflow-y-auto lg:h-[calc(100vh-80px)] lg:overflow-hidden space-y-6 animate-in fade-in duration-700 w-full">
      


      {/* HEADER BÚSQUEDA PREMIUM */}
      <div className="relative group">
        <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
        <div className="relative glass-panel p-5 rounded-2xl border border-white/10 dark:border-white/5 flex flex-col md:flex-row gap-5 justify-between items-center bg-white/40 dark:bg-black/40 backdrop-blur-xl">
          <div className="flex gap-4 items-center w-full md:w-auto flex-1">
            <div className="relative flex-1 md:max-w-md group/input">
              <Search className="absolute left-4 top-3.5 text-blue-500 group-focus-within/input:text-cyan-400 transition-colors" size={20} />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') loadHistorial(); }}
                placeholder="Buscar (Serie, Modelo, Cliente, Orden...)"
                className="w-full bg-white/60 dark:bg-black/60 border border-[var(--surface-border)] rounded-xl pl-12 pr-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-transparent transition-all shadow-inner"
              />
            </div>
            <button 
              onClick={loadHistorial}
              className="bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white px-6 py-3 rounded-xl text-sm font-bold transition-all shadow-lg shadow-blue-500/25 hover:shadow-cyan-500/40 hover:scale-105 active:scale-95"
            >
              Buscar
            </button>
          </div>
          
          <div className="flex gap-4 items-center">
            <div className="relative">
              <select 
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="appearance-none bg-white/60 dark:bg-black/60 border border-[var(--surface-border)] rounded-xl pl-4 pr-10 py-3 text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer hover:bg-white/80 dark:hover:bg-black/80 transition-colors"
              >
                <option value="todos">🌟 Todas las Órdenes</option>
                <option value="pendientes">⏳ Pendientes / Recibidos</option>
                <option value="entregados">✅ Entregados</option>
                <option value="papelera">🗑️ Papelera</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-foreground-muted">
                <ChevronRight className="h-4 w-4 rotate-90" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SPLIT PANE */}
      <div className="flex flex-col lg:flex-row gap-6 flex-1 overflow-visible lg:overflow-hidden pb-4 ">
        
        {/* PANEL IZQUIERDO: LISTA */}
        <div className="w-full lg:w-[45%] glass-panel border border-[var(--surface-border)] rounded-2xl overflow-hidden flex flex-col bg-white/20 dark:bg-black/20 shadow-xl">
          <div className="bg-gradient-to-b from-slate-100 to-white dark:from-slate-900 dark:to-black/50 border-b border-[var(--surface-border)] p-4 shadow-sm grid grid-cols-12 gap-2 text-[10px] font-black text-foreground-muted uppercase tracking-widest">
            <div className="col-span-1">Orden</div>
            <div className="col-span-2">Fecha</div>
            <div className="col-span-3">Cliente</div>
            <div className="col-span-2">Equipo</div>
            <div className="col-span-2">Seguridad</div>
            <div className="col-span-2 text-center">Estado</div>
          </div>
          
          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full text-blue-500 space-y-4">
                <RefreshCw className="animate-spin" size={32}/>
                <p className="font-medium text-foreground-muted animate-pulse">Consultando base de datos...</p>
              </div>
            ) : orders.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-foreground-muted space-y-4 p-8 text-center">
                <Search size={48} className="opacity-20"/>
                <p className="font-medium text-lg">No se encontraron órdenes</p>
                <p className="text-sm opacity-60">Intenta con otros filtros o términos de búsqueda.</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--surface-border)] p-2">
                {orders.map((o, index) => (
                  <div 
                    key={o.id_orden} 
                    onClick={() => setSelectedOrder(o)}
                    className={`grid grid-cols-12 gap-2 p-3 text-sm cursor-pointer rounded-xl transition-all duration-300 transform ${
                      selectedOrder?.id_orden === o.id_orden 
                        ? 'bg-gradient-to-r from-blue-500/10 to-cyan-500/5 dark:from-blue-500/20 dark:to-cyan-500/10 border-l-4 border-l-blue-500 shadow-md translate-x-1 scale-[1.01]' 
                        : 'border-l-4 border-l-transparent hover:bg-black/5 dark:hover:bg-white/5 hover:translate-x-1'
                    }`}
                    style={{ animationDelay: `${index * 50}ms` }}
                  >
                    <div className="col-span-1 font-black text-foreground flex items-center gap-1">
                      <span className="text-blue-500">#</span>{o.id_orden}
                    </div>
                    <div className="col-span-2 text-foreground-muted text-xs flex items-center">
                      {new Date(o.fecha_ingreso).toLocaleDateString('es-HN', {day:'2-digit', month:'short', year:'2-digit'})}
                    </div>
                    <div className="col-span-3 text-foreground font-bold truncate flex items-center">{o.cliente.nombre_completo}</div>
                    <div className="col-span-2 text-foreground-muted truncate flex items-center">{o.equipo.modelo}</div>
                    <div className="col-span-2 text-foreground-muted text-xs truncate flex items-center font-mono">
                      {(o.seguridad_dispositivo || 'N/A').replace(/PatrÃ³n/g, 'Patrón')}
                    </div>
                    <div className="col-span-2 flex items-center justify-center">
                      <span className={`text-[9px] uppercase font-black px-2.5 py-1 rounded-full border ${
                        o.estado === 'Entregado' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400' :
                        o.estado === 'Recibido' ? 'bg-orange-500/10 text-orange-600 border-orange-500/30 dark:text-orange-400' :
                        'bg-blue-500/10 text-blue-600 border-blue-500/30 dark:text-blue-400'
                      }`}>
                        {o.estado}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* PANEL DERECHO: DETALLES PREMIUM */}
        <div className="w-full lg:flex-1 relative group/panel lg:min-w-0">
          <div className="absolute -inset-0.5 bg-gradient-to-b from-blue-500/20 to-transparent rounded-3xl blur opacity-0 group-hover/panel:opacity-100 transition duration-1000"></div>
          <div className="relative h-full glass-panel border border-[var(--surface-border)] rounded-2xl overflow-y-auto bg-white/60 dark:bg-black/40 backdrop-blur-2xl shadow-2xl">
            {selectedOrder ? (
              <div className="p-8 flex flex-col min-h-full animate-in slide-in-from-right-8 fade-in duration-500">
                
                {/* CABECERA DETALLES */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 border-b border-[var(--surface-border)] pb-6 gap-4">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="p-2 bg-blue-500/10 text-blue-500 rounded-xl">
                        <FileText size={24} />
                      </div>
                      <h2 className="text-4xl font-black bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent">
                        ORDEN #{selectedOrder.id_orden}
                      </h2>
                    </div>
                    <p className="text-sm text-foreground-muted font-medium flex items-center gap-2">
                      <Calendar size={14} className="text-cyan-500"/>
                      Ingreso: <span className="text-foreground">{new Date(selectedOrder.fecha_ingreso).toLocaleString('es-HN')}</span>
                    </p>
                  </div>
                  
                  <div className={`px-5 py-2.5 rounded-xl font-black text-sm tracking-wider border shadow-sm ${
                    selectedOrder.estado === 'Entregado' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 shadow-emerald-500/20' : 
                    'bg-orange-500/10 text-orange-600 border-orange-500/30 shadow-orange-500/20'
                  }`}>
                    {selectedOrder.estado.toUpperCase()}
                  </div>
                </div>

                {/* TARJETAS CLIENTE Y EQUIPO */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
                  <div className="relative overflow-hidden bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-black border border-[var(--surface-border)] p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow group/card">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover/card:opacity-10 transition-opacity"><User size={64}/></div>
                    <p className="text-xs text-foreground-muted font-black tracking-widest mb-2 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div> CLIENTE
                    </p>
                    <p className="text-lg font-black text-foreground mb-1">{selectedOrder.cliente.nombre_completo}</p>
                    <p className="text-sm text-foreground-muted flex items-center gap-2">
                      <span className="font-mono bg-black/5 dark:bg-white/10 px-2 py-0.5 rounded">{selectedOrder.cliente.telefono || 'N/A'}</span> 
                      • {selectedOrder.cliente.identidad || 'Sin ID'}
                    </p>
                  </div>
                  
                  <div className="relative overflow-hidden bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-black border border-[var(--surface-border)] p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow group/card">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover/card:opacity-10 transition-opacity"><MonitorSmartphone size={64}/></div>
                    <p className="text-xs text-foreground-muted font-black tracking-widest mb-2 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-cyan-500"></div> EQUIPO
                    </p>
                    <p className="text-lg font-black text-foreground mb-1">{selectedOrder.equipo.marca} {selectedOrder.equipo.modelo}</p>
                    <p className="text-sm text-foreground-muted font-mono bg-black/5 dark:bg-white/10 px-2 py-0.5 rounded w-max">
                      SN/IMEI: {selectedOrder.equipo.imei_serie || 'N/A'}
                    </p>
                  </div>
                </div>

                {/* DETALLES DE DIAGNÓSTICO */}
                <div className="space-y-5 flex-1">
                  
                  {/* Problema */}
                  <div className="relative bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl p-5 overflow-hidden group/prob">
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-500"></div>
                    <p className="text-xs text-red-600 dark:text-red-400 font-black tracking-widest mb-3 flex items-center gap-2">
                      <Activity size={16}/> PROBLEMA REPORTADO
                    </p>
                    <p className="text-sm text-foreground leading-relaxed font-medium">{selectedOrder.problema_reportado}</p>
                  </div>
                  
                  {/* Trabajo */}
                  <div className="relative bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-5 min-h-[120px] overflow-hidden group/work">
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500"></div>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-black tracking-widest mb-3 flex items-center gap-2">
                      <Wrench size={16}/> TRABAJO REALIZADO
                    </p>
                    <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed font-medium">
                      {selectedOrder.trabajo_realizado || <span className="text-emerald-600/60 italic flex items-center gap-2"><RefreshCw size={14} className="animate-spin"/> Pendiente de diagnóstico / reparación...</span>}
                    </p>
                  </div>

                  {/* Metadatos (Clave / Técnico) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-white/50 dark:bg-black/30 p-4 rounded-xl border border-[var(--surface-border)] shadow-sm">
                      <p className="text-[10px] text-foreground-muted font-black tracking-widest uppercase flex items-center gap-1.5 mb-1"><Lock size={12} className="text-orange-500"/> Patrón / Clave</p>
                      <PatternVisualizer patternString={selectedOrder.seguridad_dispositivo || 'Ninguna'} />
                    </div>
                    <div className="bg-white/50 dark:bg-black/30 p-4 rounded-xl border border-[var(--surface-border)] shadow-sm">
                      <p className="text-[10px] text-foreground-muted font-black tracking-widest uppercase flex items-center gap-1.5 mb-1"><User size={12} className="text-cyan-500"/> Recibido Por</p>
                      <p className="text-sm font-bold text-foreground">{selectedOrder.usuario_recibe || 'N/A'}</p>
                    </div>
                    <div className="bg-white/50 dark:bg-black/30 p-4 rounded-xl border border-[var(--surface-border)] shadow-sm">
                      <p className="text-[10px] text-foreground-muted font-black tracking-widest uppercase flex items-center gap-1.5 mb-1"><CheckCircle size={12} className="text-blue-500"/> Entregado Por</p>
                      <p className="text-sm font-bold text-foreground">{selectedOrder.usuario_entrega || (selectedOrder.estado === 'Entregado' ? 'N/A' : 'En taller')}</p>
                    </div>
                  </div>
                </div>

                {/* FOOTER ACCIONES & COBRO */}
                <div className="mt-8 border-t border-[var(--surface-border)] pt-6 flex flex-col md:flex-row items-center justify-between gap-6 ">
                  
                  <div className="flex gap-3 w-full md:w-auto flex-wrap">
                    <button onClick={handlePrint} className="flex items-center justify-center gap-2 px-5 py-3 bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl text-sm font-bold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-all hover:scale-105 active:scale-95 shadow-sm">
                      <Printer size={16} className="text-blue-500" /> Imprimir
                    </button>
                    <button onClick={handlePrintLabel} className="flex items-center justify-center gap-2 px-5 py-3 bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl text-sm font-bold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-all hover:scale-105 active:scale-95 shadow-sm">
                      <Tag size={16} className="text-purple-500" /> Etiqueta
                    </button>
                    <button onClick={openEditModal} className="flex items-center justify-center gap-2 px-5 py-3 bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl text-sm font-bold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-all hover:scale-105 active:scale-95 shadow-sm">
                      <Edit size={16} className="text-cyan-500" /> Editar
                    </button>
                  </div>
                  
                  <div className="text-right w-full md:w-auto bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-900/30 px-6 py-4 rounded-2xl shadow-inner">
                    <p className="text-[10px] font-black tracking-widest uppercase text-emerald-600 dark:text-emerald-500 mb-1">Total Cobrado / A Cobrar</p>
                    <p className="text-4xl font-black text-emerald-600 dark:text-emerald-400 drop-shadow-sm">
                      <span className="text-2xl mr-1">L.</span>
                      {selectedOrder.costo.toFixed(2)}
                    </p>
                  </div>
                  
                </div>

              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-foreground-muted p-12 text-center">
                <div className="relative mb-8 group-hover/panel:scale-110 transition-transform duration-700">
                  <div className="absolute inset-0 bg-blue-500 blur-3xl opacity-20 rounded-full"></div>
                  <MonitorSmartphone size={80} className="relative text-blue-500/50 dark:text-blue-400/30 drop-shadow-2xl" />
                </div>
                <h3 className="text-2xl font-black mb-3 bg-gradient-to-r from-slate-600 to-slate-400 dark:from-white dark:to-slate-400 bg-clip-text text-transparent">Centro de Historiales</h3>
                <p className="max-w-md font-medium text-sm leading-relaxed opacity-70">
                  Haz clic en cualquier orden del panel izquierdo para visualizar su reporte completo, detalles de diagnóstico y acciones disponibles.
                </p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* MODAL DE EDICIÓN */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in ">
          <div className="glass-panel w-full max-w-2xl bg-white dark:bg-slate-900 border border-[var(--surface-border)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="p-6 border-b border-[var(--surface-border)] flex justify-between items-center bg-blue-50 dark:bg-blue-900/10">
              <h2 className="text-xl font-black text-blue-600 dark:text-blue-400 flex items-center gap-2">
                <Edit size={20} /> Modificar Orden #{selectedOrder?.id_orden}
              </h2>
              <button onClick={() => setIsEditModalOpen(false)} className="text-foreground-muted hover:text-red-500 transition-colors">
                ✕ Cerrar
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-sm font-bold text-foreground-muted mb-1">Problema Reportado</label>
                <textarea 
                  value={editData.problema}
                  onChange={(e) => setEditData({ ...editData, problema: e.target.value })}
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500 min-h-[80px]"
                />
              </div>
              
              <div>
                <label className="block text-sm font-bold text-foreground-muted mb-1">Trabajo Realizado <span className="text-xs font-normal text-cyan-600">(Tu firma se añadirá automáticamente)</span></label>
                <textarea 
                  value={editData.trabajo}
                  onChange={(e) => setEditData({ ...editData, trabajo: e.target.value })}
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500 min-h-[120px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-foreground-muted mb-1">Estado de Orden</label>
                  <select 
                    value={editData.estado}
                    onChange={(e) => setEditData({ ...editData, estado: e.target.value })}
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                  >
                    <option value="Recibido">Recibido</option>
                    <option value="Entregado">Entregado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-foreground-muted mb-1">Técnico que Recibió</label>
                  <select 
                    value={editData.id_usuario_recibe || ''}
                    onChange={(e) => setEditData({ ...editData, id_usuario_recibe: e.target.value ? Number(e.target.value) : null })}
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                  >
                    <option value="">(Sin asignar / N/A)</option>
                    {usuariosList.map((u: any) => (
                      <option key={u.id_usuario} value={u.id_usuario}>
                        {u.usuario} ({u.rol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-foreground-muted mb-1">Costo (L.)</label>
                  <input 
                    type="number" 
                    min="0"
                    value={editData.costo}
                    onChange={(e) => setEditData({ ...editData, costo: e.target.value })}
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-foreground-muted mb-1">Patrón / Clave</label>
                  <input 
                    type="text" 
                    value={editData.clave}
                    onChange={(e) => setEditData({ ...editData, clave: e.target.value })}
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-center">
                <label className="flex items-center gap-3 cursor-pointer mt-2">
                  <input 
                    type="checkbox"
                    checked={editData.eliminado}
                    onChange={(e) => setEditData({ ...editData, eliminado: e.target.checked })}
                    className="w-5 h-5 rounded border-gray-300 text-red-600 focus:ring-red-500"
                  />
                  <span className="text-sm font-bold text-red-600">Eliminar Orden (Mandar a Papelera)</span>
                </label>
              </div>

              {/* Botones de fotos desactivados temporalmente */}
              <div className="flex gap-4 pt-2">
                <button disabled className="flex-1 py-2 px-4 bg-slate-100 dark:bg-slate-800 text-foreground-muted rounded-lg text-sm font-bold opacity-50 cursor-not-allowed border border-dashed border-slate-300 dark:border-slate-700">
                  📷 Agregar Fotos (Próximamente)
                </button>
                <button disabled className="flex-1 py-2 px-4 bg-slate-100 dark:bg-slate-800 text-foreground-muted rounded-lg text-sm font-bold opacity-50 cursor-not-allowed border border-dashed border-slate-300 dark:border-slate-700">
                  🖼️ Ver Fotos (Próximamente)
                </button>
              </div>

              <div className="pt-4 border-t border-[var(--surface-border)]">
                <label className="block text-sm font-bold text-red-500 mb-1">Autorización requerida (Contraseña)</label>
                <input 
                  type="password" 
                  value={editData.password}
                  onChange={(e) => setEditData({ ...editData, password: e.target.value })}
                  placeholder="Escribe tu contraseña de sistema para guardar..."
                  className="w-full bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="p-6 border-t border-[var(--surface-border)] flex gap-4 bg-slate-50 dark:bg-black/20">
              <button 
                onClick={() => setIsEditModalOpen(false)}
                className="flex-1 py-3 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground font-bold rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={handleSaveEdit}
                disabled={isSaving}
                className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg transition-colors"
              >
                {isSaving ? 'Guardando...' : 'Confirmar Cambios'}
              </button>
            </div>
          </div>
        </div>
      )}
            {/* Hidden receipt for printing */}
        {/* Exact replica of IngresoClient print logic */}
        {/* Exact replica of IngresoClient print modal */}
      {isReceiptModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in print-container-wrapper">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden no-print">
            <div className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-500 mb-2">
                <Printer size={32} />
              </div>
              <h2 className="text-xl font-bold text-cyan-500">Imprimir Orden</h2>
              <p className="text-sm text-foreground-muted mb-2">¿Desea imprimir la orden de servicio?</p>
              
              <div className="flex gap-2 w-full mt-4">
                <button 
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="flex-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
                >
                  Cerrar
                </button>
                <button 
                  onClick={async () => {
                    const currentSettings = getPrintSettings();
                    setPrintSettings(currentSettings);
                    const printer = currentSettings?.receiptPrinter;
                    if (currentSettings?.mode === 'QZTRAY' && printer) {
                      await printHTMLSilent(printer, 'print-orden-historial');
                    } else if (currentSettings?.mode === 'PDF') {
                      await generatePDF('print-orden-historial', `Ticket_Orden_${selectedOrder.id_orden}.pdf`);
                      setIsReceiptModalOpen(false);
                    } else {
                      await printHTMLBrowserClean('print-orden-historial');
                      setIsReceiptModalOpen(false);
                    }
                  }}
                  className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-cyan-500/20"
                >
                  Imprimir
                </button>
              </div>
            </div>
          </div>
          
          <div id="print-orden-historial" className="print-ticket hidden print:block">
             {(() => {
               const activeStore = selectedOrder?.tienda || storeInfo;
               const isEntregado = selectedOrder?.estado === 'Entregado';
               const tecnicoAtendio = isEntregado
                 ? (selectedOrder.usuario_entrega || selectedOrder.usuario_recibe || "Técnico")
                 : (selectedOrder.usuario_recibe || selectedOrder.usuario_entrega || "Técnico");
               const fechaTicket = isEntregado && selectedOrder.fecha_entrega
                 ? new Date(selectedOrder.fecha_entrega).toLocaleString('es-HN')
                 : (selectedOrder.fecha_ingreso ? new Date(selectedOrder.fecha_ingreso).toLocaleString() : new Date().toLocaleString());
               return (
                 <TicketReceipt
                  type={isEntregado ? "entrega_taller" : "taller"}
                  storeName={activeStore?.Nombre || "Empresa"}
                  propietario={activeStore?.propietario}
                  rtn={activeStore?.rtn}
                  direccion={activeStore?.Direccion}
                  telefono={activeStore?.Telefono}
                  telefono_secundario={activeStore?.telefono_secundario}
                  facebook={activeStore?.facebook}
                  instagram={activeStore?.instagram}
                  correo_electronico={activeStore?.correo_electronico}
                  ticketTitle={isEntregado ? "COMPROBANTE DE ENTREGA" : "ORDEN DE SERVICIO"}
                  numeroOrden={selectedOrder.id_orden}
                  fecha={fechaTicket}
                  cliente={selectedOrder.cliente?.nombre_completo || "CONSUMIDOR FINAL"}
                  clienteApellido={selectedOrder.cliente?.apellido || ""}
                  equipo={
                    selectedOrder.equipo?.marca &&
                    !selectedOrder.equipo?.modelo
                      ?.toUpperCase()
                      .startsWith(selectedOrder.equipo.marca.toUpperCase())
                      ? `${selectedOrder.equipo.marca} ${selectedOrder.equipo?.modelo || ""}`.trim()
                      : selectedOrder.equipo?.modelo || "Equipo"
                  }
                  imeiSerie={selectedOrder.equipo?.imei_serie || "N/A"}
                  cajero={tecnicoAtendio}
                  sintomas={selectedOrder.problema_reportado}
                  observaciones={selectedOrder.trabajo_realizado || ""}
                  trabajoRealizado={selectedOrder.trabajo_realizado || ""}
                  seguridad={selectedOrder.seguridad_dispositivo}
                  presupuestoEstimado={Number(selectedOrder.costo ?? 0)}
                  costo={Number(selectedOrder.costo ?? 0)}
                  subtotal={Number(selectedOrder.costo ?? 0)}
                  isv={0}
                  total={Number(selectedOrder.costo ?? 0)}
                  abonoPrevio={0}
                  politicasGarantia={activeStore?.politicas_garantia || ""}
                  mensajeFinal={activeStore?.mensaje_ticket_taller || ""}
                />
               );
             })()}
          </div>
        </div>
      )}
    </div>
  );
}