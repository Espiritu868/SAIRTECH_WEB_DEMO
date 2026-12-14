"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Search, Shield, Clock, AlertTriangle, CheckCircle2, QrCode, Printer, FileText, Smartphone, Calendar, User, FileClock, X, Wrench } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { searchGarantias, createReclamo, updateReclamoEstado } from "./actions";
import QRCode from "react-qr-code";
import { PrintSettings, getPrintSettings, findPrinters, printHTMLSilent, printHTMLBrowserClean, generatePDF } from "@/lib/PrintService";
import PolizaReceipt from "@/components/ui/PolizaReceipt";

type Garantia = {
  id_detalle: number;
  id_venta: number;
  fecha_compra: Date;
  fecha_vencimiento: Date;
  dias_garantia: number;
  dias_restantes: number;
  is_vencida: boolean;
  cliente_nombre: string;
  cliente_telefono: string;
  producto: string;
  imei: string;
  precio: number;
  reclamos: any[];
};

export default function GarantiasClient() {
  const { activeStoreId, storeInfo } = useStore() as any;
  const [session, setSession] = useState<{user: {id: number, usuario: string}} | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [garantias, setGarantias] = useState<Garantia[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [selectedGarantia, setSelectedGarantia] = useState<Garantia | null>(null);
  
  // Reclamos modal
  const [isReclamoModalOpen, setIsReclamoModalOpen] = useState(false);
  const [reclamoNotas, setReclamoNotas] = useState("");

  useEffect(() => {
    fetch('/api/auth/session').then(res => res.json()).then(data => {
      if(data.success && data.user) {
        setSession({ user: { id: data.user.userId, usuario: data.user.userName }});
      }
    });
  }, []);

  useEffect(() => {
    if (activeStoreId) {
      loadGarantias();
    }
  }, [activeStoreId]);

  const loadGarantias = async () => {
    if (!activeStoreId) return;
    setIsLoading(true);
    const results = await searchGarantias(Number(activeStoreId), searchTerm);
    setGarantias(results);
    setIsLoading(false);
    
    // Update selected si estaba abierta
    if (selectedGarantia) {
      const updated = results.find(g => g.id_detalle === selectedGarantia.id_detalle);
      if (updated) setSelectedGarantia(updated);
    }
  };

  useEffect(() => {
    const delay = setTimeout(() => {
      loadGarantias();
    }, 500);
    return () => clearTimeout(delay);
  }, [searchTerm]);

  const stats = useMemo(() => {
    const vigentes = garantias.filter(g => !g.is_vencida);
    const vencenPronto = vigentes.filter(g => g.dias_restantes <= 7);
    const vencidasEsteMes = garantias.filter(g => {
      if (!g.is_vencida) return false;
      const now = new Date();
      return g.fecha_vencimiento.getMonth() === now.getMonth() && g.fecha_vencimiento.getFullYear() === now.getFullYear();
    });
    
    return {
      vigentes: vigentes.length,
      vencenPronto: vencenPronto.length,
      vencidasEsteMes: vencidasEsteMes.length,
      total: garantias.length
    };
  }, [garantias]);

  const [printSettings, setPrintSettings] = useState<PrintSettings>(getPrintSettings());

  useEffect(() => {
    setPrintSettings(getPrintSettings());
  }, []);

  const handlePrint = async () => {
    if (!selectedGarantia) return;
    const currentSettings = getPrintSettings();
    setPrintSettings(currentSettings);
    const printer = currentSettings.receiptPrinter;
    if (currentSettings.mode === 'QZTRAY' && printer) {
      await printHTMLSilent(printer, "print-root");
    } else if (currentSettings.mode === 'PDF') {
      await generatePDF('print-root', `Poliza_Garantia_${selectedGarantia.id_venta}.pdf`);
    } else {
      await printHTMLBrowserClean('print-root');
    }
  };

  const handleCreateReclamo = async () => {
    if (!selectedGarantia || !session?.user || !reclamoNotas.trim()) return;
    
    const res = await createReclamo(selectedGarantia.id_detalle, session.user.id, reclamoNotas);
    if (res.success) {
      setReclamoNotas("");
      setIsReclamoModalOpen(false);
      loadGarantias();
    } else {
      alert("Error: " + res.error);
    }
  };

  return (
    <div className="flex h-full gap-6 print:block print:gap-0 print:m-0 print:p-0">
      {/* Columna Izquierda: Listado */}
      <div className="flex-1 flex flex-col h-full bg-background rounded-2xl border border-[var(--surface-border)] overflow-hidden shadow-sm print:hidden no-print">
        
        {/* Dashboard Métricas */}
        <div className="grid grid-cols-4 gap-4 p-4 bg-white/5 dark:bg-black/20 border-b border-[var(--surface-border)]">
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 flex flex-col items-center justify-center">
            <span className="text-3xl font-black text-emerald-500">{stats.vigentes}</span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1 uppercase tracking-wider">Vigentes</span>
          </div>
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex flex-col items-center justify-center">
            <span className="text-3xl font-black text-amber-500">{stats.vencenPronto}</span>
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-1 uppercase tracking-wider">Vencen en &lt; 7 días</span>
          </div>
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex flex-col items-center justify-center">
            <span className="text-3xl font-black text-red-500">{stats.vencidasEsteMes}</span>
            <span className="text-xs font-bold text-red-600 dark:text-red-400 mt-1 uppercase tracking-wider">Vencidas este mes</span>
          </div>
          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex flex-col items-center justify-center">
            <span className="text-3xl font-black text-blue-500">{stats.total}</span>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400 mt-1 uppercase tracking-wider">Total Histórico</span>
          </div>
        </div>

        {/* Buscador */}
        <div className="p-4 border-b border-[var(--surface-border)]">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground-muted" size={20} />
            <input 
              type="text" 
              placeholder="Buscar por IMEI, cliente, ticket o equipo..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full bg-[var(--surface-sunken)] border border-[var(--surface-border)] rounded-xl pl-12 pr-4 py-3 text-foreground font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all"
            />
          </div>
        </div>

        {/* Tabla */}
        <div className="flex-1 overflow-auto p-4 custom-scrollbar">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-40 text-foreground-muted">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
              Cargando garantías...
            </div>
          ) : garantias.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-foreground-muted">
              <Shield size={48} className="mb-4 opacity-20" />
              <p>No se encontraron garantías</p>
            </div>
          ) : (
            <div className="space-y-2">
              {garantias.map(g => (
                <div 
                  key={g.id_detalle} 
                  onClick={() => setSelectedGarantia(g)}
                  className={`flex flex-col p-4 rounded-xl border cursor-pointer transition-all ${selectedGarantia?.id_detalle === g.id_detalle ? 'bg-blue-500/10 border-blue-500' : 'bg-[var(--surface)] border-[var(--surface-border)] hover:border-blue-500/50 hover:shadow-md'}`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 bg-slate-200 dark:bg-slate-800 text-foreground-muted font-bold text-xs rounded-lg">
                        TICKET #{g.id_venta}
                      </span>
                      {g.is_vencida ? (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 rounded-full">
                          <X size={12} /> VENCIDA
                        </span>
                      ) : g.dias_restantes <= 7 ? (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded-full">
                          <AlertTriangle size={12} /> {g.dias_restantes} DÍAS
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-full">
                          <CheckCircle2 size={12} /> VIGENTE
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-foreground-muted font-medium">
                      Compra: {new Date(g.fecha_compra).toLocaleDateString('es-HN')}
                    </span>
                  </div>
                  
                  <h3 className="font-bold text-foreground text-sm truncate">{g.producto}</h3>
                  <div className="flex items-center gap-4 mt-2">
                    <p className="text-xs font-mono text-blue-600 dark:text-blue-400 font-bold bg-blue-500/10 px-2 py-1 rounded-md">
                      IMEI: {g.imei}
                    </p>
                    <p className="text-xs text-foreground-muted font-medium truncate flex-1">
                      <User size={12} className="inline mr-1 opacity-50"/> 
                      {g.cliente_nombre}
                    </p>
                  </div>

                  {/* Barra de Progreso de Garantía */}
                  {!g.is_vencida && (
                    <div className="mt-4">
                      <div className="flex justify-between text-[10px] font-bold mb-1">
                        <span className="text-emerald-600 dark:text-emerald-400">Progreso de Garantía</span>
                        <span className={g.dias_restantes <= 7 ? 'text-amber-500' : 'text-foreground-muted'}>
                          Faltan {g.dias_restantes} días
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-1000 ${g.dias_restantes <= 7 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                          style={{ width: `${Math.max(0, 100 - (g.dias_restantes / g.dias_garantia * 100))}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Columna Derecha: Póliza Digital */}
      <div className="w-[450px] flex flex-col h-full bg-gradient-to-b from-[var(--surface)] to-background rounded-3xl border border-[var(--surface-border)] overflow-hidden shadow-2xl relative print:hidden no-print">
        {/* Decorative backdrop elements */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 blur-[100px] pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-amber-500/10 blur-[100px] pointer-events-none" />
        
        {selectedGarantia ? (
          <div className="relative z-10 flex flex-col h-full">
            <div className={`p-8 border-b border-[var(--surface-border)]/50 flex flex-col items-center justify-center gap-4 ${selectedGarantia.is_vencida ? 'bg-red-500/5' : 'bg-blue-500/5'}`}>
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-white backdrop-blur-md border ${selectedGarantia.is_vencida ? 'bg-red-500/90 border-red-400 shadow-xl shadow-red-500/30' : 'bg-blue-500/90 border-blue-400 shadow-xl shadow-blue-500/30'}`}>
                <Shield size={32} />
              </div>
              <div className="text-center">
                <h2 className="text-xl font-black text-foreground tracking-tight">Póliza de Garantía</h2>
                <div className={`mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${selectedGarantia.is_vencida ? 'bg-red-500/20 text-red-500' : 'bg-blue-500/20 text-blue-500'}`}>
                  {selectedGarantia.is_vencida ? <X size={14}/> : <CheckCircle2 size={14}/>}
                  {selectedGarantia.is_vencida ? 'ESTADO: VENCIDA' : 'ESTADO: VIGENTE'}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-8 custom-scrollbar">
              
              {/* Info principal (Estilo Tarjeta) */}
              <div className="bg-white/5 dark:bg-black/20 backdrop-blur-xl border border-white/10 dark:border-white/5 rounded-3xl p-6 mb-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)]">
                <Smartphone size={32} className="mx-auto mb-4 text-blue-500 opacity-80" />
                <h3 className="font-bold text-foreground text-base mb-2">{selectedGarantia.producto}</h3>
                <div className="inline-block bg-blue-500/10 border border-blue-500/20 px-4 py-2 rounded-xl mb-6">
                  <p className="text-xs font-bold text-foreground-muted uppercase tracking-widest mb-1">Identificador (IMEI/SN)</p>
                  <p className="text-xl font-mono font-black text-blue-600 dark:text-blue-400 tracking-wider">
                    {selectedGarantia.imei}
                  </p>
                </div>
                
                <div className="grid grid-cols-2 gap-4 text-left border-t border-[var(--surface-border)] pt-4">
                  <div>
                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider mb-1">Cliente</p>
                    <p className="text-sm font-semibold text-foreground line-clamp-1">{selectedGarantia.cliente_nombre}</p>
                    {selectedGarantia.cliente_telefono && (
                      <p className="text-xs text-foreground-muted">{selectedGarantia.cliente_telefono}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider mb-1">Ticket / Factura</p>
                    <p className="text-sm font-semibold text-foreground">#{selectedGarantia.id_venta}</p>
                  </div>
                </div>
              </div>

              {/* Fechas */}
              {/* Fechas */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-xl p-4 flex gap-3 items-center">
                  <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-foreground-muted">
                    <Calendar size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider mb-1">Días Restantes</p>
                    <p className={`text-sm font-bold ${selectedGarantia.is_vencida ? 'text-red-500' : 'text-emerald-500'}`}>
                      {selectedGarantia.is_vencida ? '0 Días' : `${selectedGarantia.dias_restantes} Días`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-left border-t border-[var(--surface-border)] pt-6 mb-6">
                <div className="bg-white/5 dark:bg-black/20 rounded-xl p-3 border border-white/5">
                  <p className="text-[10px] text-foreground-muted font-bold uppercase mb-1 flex items-center gap-1"><Calendar size={12}/> Emitida</p>
                  <p className="text-sm font-bold text-foreground">
                    {new Date(selectedGarantia.fecha_compra).toLocaleDateString('es-HN')}
                  </p>
                </div>
                <div className="bg-white/5 dark:bg-black/20 rounded-xl p-3 border border-white/5">
                  <p className="text-[10px] text-foreground-muted font-bold uppercase mb-1 flex items-center gap-1"><FileClock size={12}/> Vence</p>
                  <p className={`text-sm font-bold ${selectedGarantia.is_vencida ? 'text-red-500' : 'text-emerald-500'}`}>
                    {new Date(selectedGarantia.fecha_vencimiento).toLocaleDateString('es-HN')}
                  </p>
                </div>
              </div>

              {/* QR Code */}
              <div className="flex flex-col items-center justify-center bg-white rounded-3xl p-6 mb-8 border border-[var(--surface-border)] shadow-xl shadow-black/5 dark:shadow-white/5 group">
                <div className="bg-white p-2 rounded-2xl group-hover:scale-105 transition-transform duration-300">
                  <QRCode 
                    value={`${window.location.origin}/verificar-garantia/${selectedGarantia.id_detalle}`}
                    size={160}
                    level="H"
                    className="rounded-lg"
                  />
                </div>
                <p className="text-xs text-slate-500 font-bold mt-4 tracking-wide uppercase">Escanea para verificar validez</p>
              </div>

              {/* Historial de Reclamos */}
              {selectedGarantia.reclamos.length > 0 && (
                <div className="mb-6">
                  <h4 className="text-xs font-black uppercase text-foreground-muted tracking-wider mb-3 flex items-center gap-2">
                    <FileClock size={14} /> Historial de Reclamos
                  </h4>
                  <div className="space-y-3">
                    {selectedGarantia.reclamos.map(r => (
                      <div key={r.id_reclamo} className="bg-white/5 dark:bg-black/20 border border-white/5 rounded-xl p-3 text-sm shadow-sm backdrop-blur-sm">
                        <div className="flex justify-between items-center mb-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${r.estado === 'En Revisión' ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' : r.estado === 'Aprobado' ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30' : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted border border-slate-300 dark:border-slate-700'}`}>
                            {r.estado}
                          </span>
                          <span className="text-[10px] text-foreground-muted font-bold">{new Date(r.fecha_reclamo).toLocaleDateString()}</span>
                        </div>
                        <p className="text-foreground-muted text-xs font-medium italic">"{r.notas_tecnico}"</p>
                        <p className="text-[10px] font-bold text-foreground mt-2 flex justify-end opacity-70">Atendió: {r.Usuario.usuario}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Acciones */}
            <div className="p-6 border-t border-[var(--surface-border)]/50 bg-background/50 backdrop-blur-xl grid grid-cols-2 gap-4">
              <button 
                onClick={handlePrint}
                className="flex items-center justify-center gap-2 bg-[var(--surface)] hover:bg-[var(--surface-border)] border border-[var(--surface-border)] text-foreground font-bold py-3.5 px-4 rounded-xl transition-all shadow-sm hover:shadow-md text-sm active:scale-95"
              >
                <Printer size={18} /> Imprimir Póliza
              </button>
              
              <button 
                onClick={() => setIsReclamoModalOpen(true)}
                disabled={selectedGarantia.is_vencida}
                className={`flex items-center justify-center gap-2 font-bold py-3.5 px-4 rounded-xl transition-all text-sm shadow-lg active:scale-95 ${selectedGarantia.is_vencida ? 'bg-slate-100 dark:bg-slate-900 text-slate-400 cursor-not-allowed border border-[var(--surface-border)] shadow-none' : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white shadow-orange-500/30 hover:shadow-orange-500/50'}`}
              >
                <Wrench size={18} /> Reclamo
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-foreground-muted p-8 text-center">
            <div className="w-20 h-20 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-6">
              <FileText size={32} className="opacity-50" />
            </div>
            <h3 className="font-bold text-foreground text-lg mb-2">Ninguna póliza seleccionada</h3>
            <p className="text-sm">Seleccione una garantía de la lista para ver sus detalles, imprimirla o registrar un reclamo.</p>
          </div>
        )}
      </div>

      {/* Modal Reclamo */}
      {isReclamoModalOpen && selectedGarantia && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in print:hidden no-print">
          <div className="bg-background border border-[var(--surface-border)] rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-amber-500/10 border-b border-amber-500/20 p-5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500 flex items-center justify-center text-white">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 className="font-black text-foreground text-lg">Registrar Reclamo</h2>
                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">Garantía del equipo {selectedGarantia.imei}</p>
              </div>
            </div>
            
            <div className="p-6">
              <label className="block text-sm font-bold text-foreground mb-2">Problema reportado por el cliente</label>
              <textarea 
                value={reclamoNotas}
                onChange={e => setReclamoNotas(e.target.value)}
                placeholder="Ej. La pantalla dejó de dar táctil en la parte superior..."
                className="w-full bg-[var(--surface-sunken)] border border-[var(--surface-border)] rounded-xl p-4 min-h-[120px] text-sm text-foreground focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none resize-none"
                autoFocus
              />
            </div>
            
            <div className="p-4 border-t border-[var(--surface-border)] flex justify-end gap-3 bg-[var(--surface-sunken)]">
              <button 
                onClick={() => setIsReclamoModalOpen(false)}
                className="px-5 py-2.5 rounded-xl font-bold text-foreground-muted hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={handleCreateReclamo}
                disabled={!reclamoNotas.trim()}
                className="px-6 py-2.5 rounded-xl font-bold bg-amber-500 hover:bg-amber-600 text-white disabled:opacity-50 transition-colors shadow-lg shadow-amber-500/20"
              >
                Registrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Elemento oculto para impresión de póliza */}
      <div id="print-root" className="print-ticket hidden print:block">
        {selectedGarantia && (
          <PolizaReceipt
            storeName={storeInfo?.Nombre || "SairTech"}
            propietario={storeInfo?.Nombre_Propietario || ""}
            rtn={storeInfo?.RTN || ""}
            direccion={storeInfo?.Direccion || ""}
            telefono={storeInfo?.Telefono || ""}
            fechaEmision={new Date().toLocaleString()}
            cajero={session?.user?.usuario || "Sistema"}
            cliente={selectedGarantia.cliente_nombre}
            items={[{
              descripcion: selectedGarantia.producto,
              imei: selectedGarantia.imei,
              dias_garantia: selectedGarantia.dias_garantia,
              politica_categoria: storeInfo?.politicas_garantia || "Condiciones de garantía aplican. Pierde validez por golpes o humedad.",
              fecha_vencimiento: selectedGarantia.fecha_vencimiento.toLocaleDateString(),
              id_detalle: selectedGarantia.id_detalle
            }]}
          />
        )}
      </div>
    </div>
  );
}
