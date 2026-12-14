"use client";

import React, { useState, useEffect, useRef } from "react";
import { Search, Printer, Receipt, RefreshCw, Calendar, User, DollarSign, Store, MapPin, Smartphone, Globe, Mail, MessageCircle, Ban, CreditCard } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { getHistorialRecibos } from "./actions";
import AnularVentaModal from "./AnularVentaModal";
import CambiarMetodoPagoModal from "./CambiarMetodoPagoModal";
import { PrintSettings, getPrintSettings, printHTMLSilent, printHTMLBrowserClean, generatePDF } from "@/lib/PrintService";
import TicketReceipt from "@/components/ui/TicketReceipt";

export default function RecibosClient() {
  const { activeStoreId } = useStore();
  
  const [ventas, setVentas] = useState<any[]>([]);
  const [selectedVenta, setSelectedVenta] = useState<any | null>(null);
  const [tiendaInfo, setTiendaInfo] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showAnularModal, setShowAnularModal] = useState(false);
  const [showCambiarMetodoModal, setShowCambiarMetodoModal] = useState(false);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(getPrintSettings());

  const loadRecibos = async () => {
    if (!activeStoreId) return;
    setLoading(true);
    const res = await getHistorialRecibos(Number(activeStoreId), searchTerm);
    if (res.success && res.data) {
      setVentas(res.data);
      if (res.tienda) setTiendaInfo(res.tienda);
      
      if (selectedVenta) {
        const updatedSelected = res.data.find((v: any) => v.id_venta === selectedVenta.id_venta);
        setSelectedVenta(updatedSelected || null);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    setPrintSettings(getPrintSettings());
  }, []);

  useEffect(() => {
    loadRecibos();
  }, [activeStoreId]);

  const handlePrint = async () => {
    const currentSettings = getPrintSettings();
    setPrintSettings(currentSettings);
    const printer = currentSettings.receiptPrinter;
    if (currentSettings.mode === 'QZTRAY' && printer) {
      await printHTMLSilent(printer, "print-receipt");
    } else if (currentSettings.mode === 'PDF') {
      await generatePDF("print-receipt", `Recibo_${selectedVenta?.id_venta || Date.now()}.pdf`);
    } else {
      await printHTMLBrowserClean("print-receipt");
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden space-y-6 animate-in fade-in duration-700">
      
      {/* HEADER BÚSQUEDA PREMIUM */}
      <div className="relative group print:hidden">
        <div className="absolute -inset-0.5 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
        <div className="relative glass-panel p-5 rounded-2xl border border-white/10 dark:border-white/5 flex flex-col md:flex-row gap-5 justify-between items-center bg-white/40 dark:bg-black/40 backdrop-blur-xl">
          <div className="flex gap-4 items-center w-full md:w-auto flex-1">
            <div className="relative flex-1 md:max-w-md group/input">
              <Search className="absolute left-4 top-3.5 text-emerald-500 group-focus-within/input:text-teal-400 transition-colors" size={20} />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') loadRecibos(); }}
                placeholder="Buscar (Ticket o Cliente...)"
                className="w-full bg-white/60 dark:bg-black/60 border border-[var(--surface-border)] rounded-xl pl-12 pr-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-transparent transition-all shadow-inner"
              />
            </div>
            <button 
              onClick={loadRecibos}
              className="bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white px-6 py-3 rounded-xl text-sm font-bold transition-all shadow-lg shadow-emerald-500/25 hover:shadow-teal-500/40 hover:scale-105 active:scale-95"
            >
              Buscar
            </button>
          </div>
        </div>
      </div>

      {/* SPLIT PANE */}
      <div className="flex flex-col lg:flex-row gap-6 flex-1 overflow-hidden pb-4">
        
        {/* PANEL IZQUIERDO: LISTA */}
        <div className="w-full lg:w-[50%] glass-panel border border-[var(--surface-border)] rounded-2xl overflow-hidden flex flex-col bg-white/20 dark:bg-black/20 shadow-xl print:hidden">
          <div className="bg-gradient-to-b from-slate-100 to-white dark:from-slate-900 dark:to-black/50 border-b border-[var(--surface-border)] p-4 shadow-sm grid grid-cols-12 gap-2 text-[10px] font-black text-foreground-muted uppercase tracking-widest">
            <div className="col-span-2">N° Ticket</div>
            <div className="col-span-2">Fecha</div>
            <div className="col-span-4">Cliente</div>
            <div className="col-span-2 text-right">Total (L.)</div>
            <div className="col-span-2 text-center">Método</div>
          </div>
          
          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full text-emerald-500 space-y-4">
                <RefreshCw className="animate-spin" size={32}/>
                <p className="font-medium text-foreground-muted animate-pulse">Cargando recibos...</p>
              </div>
            ) : ventas.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-foreground-muted space-y-4 p-8 text-center">
                <Receipt size={48} className="opacity-20"/>
                <p className="font-medium text-lg">No se encontraron tickets</p>
                <p className="text-sm opacity-60">Intenta buscar otro nombre o número de ticket.</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--surface-border)] p-2">
                {ventas.map((v, index) => (
                  <div 
                    key={v.id_venta} 
                    onClick={() => setSelectedVenta(v)}
                    className={`grid grid-cols-12 gap-2 p-3 text-sm cursor-pointer rounded-xl transition-all duration-300 transform ${
                      selectedVenta?.id_venta === v.id_venta 
                        ? 'bg-gradient-to-r from-emerald-500/10 to-teal-500/5 dark:from-emerald-500/20 dark:to-teal-500/10 border-l-4 border-l-emerald-500 shadow-md translate-x-1 scale-[1.01]' 
                        : v.estado === 'Anulada' ? 'bg-red-500/5 dark:bg-red-900/10 border-l-4 border-l-red-500 opacity-70 hover:bg-red-500/10' : 'border-l-4 border-l-transparent hover:bg-black/5 dark:hover:bg-white/5 hover:translate-x-1'
                    }`}
                    style={{ animationDelay: `${index * 30}ms` }}
                  >
                    <div className="col-span-2 font-black text-foreground flex items-center gap-1">
                      {v.id_venta}
                    </div>
                    <div className="col-span-2 text-foreground-muted text-xs flex items-center">
                      {new Date(v.fecha_venta).toLocaleDateString('es-HN')}
                    </div>
                    <div className="col-span-4 text-foreground font-bold truncate flex items-center">
                      {v.cliente.nombre_completo}
                      {v.estado === 'Anulada' && <span className="ml-2 text-[9px] bg-red-500 text-white px-1.5 py-0.5 rounded uppercase">Anulada</span>}
                    </div>
                    <div className="col-span-2 text-right font-black text-emerald-600 dark:text-emerald-400 flex items-center justify-end">
                      {v.total.toFixed(2)}
                    </div>
                    <div className="col-span-2 flex items-center justify-center">
                      {v.metodo_pago === 'Mixto' ? (
                        <span className="text-[10px] uppercase font-black px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          🔀 Mixto
                        </span>
                      ) : (
                        <span className="text-[10px] uppercase font-bold text-foreground-muted">{v.metodo_pago}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* PANEL DERECHO: DETALLES (TICKET) */}
        <div className="w-full lg:flex-1 relative group/panel flex flex-col lg:min-w-0">
          <div className="absolute -inset-0.5 bg-gradient-to-b from-emerald-500/20 to-transparent rounded-3xl blur opacity-0 group-hover/panel:opacity-100 transition duration-1000 print:hidden"></div>
          <div className="relative h-full flex flex-col glass-panel border border-[var(--surface-border)] rounded-2xl bg-slate-50 dark:bg-black/40 backdrop-blur-2xl shadow-2xl overflow-hidden print:border-none print:shadow-none print:bg-white print:dark:bg-white print:overflow-visible">
            
            {/* ENCABEZADO PANEL (SOLO PANTALLA) */}
            <div className="bg-slate-200/50 dark:bg-slate-800/50 p-4 border-b border-[var(--surface-border)] text-center print:hidden">
              <h3 className="font-bold text-foreground flex items-center justify-center gap-2">
                <Receipt size={18} className="text-emerald-500" />
                Vista Previa del Ticket
              </h3>
            </div>

            {selectedVenta ? (
              <div className="flex-1 flex flex-col items-center justify-start p-4 overflow-y-auto bg-[url('https://www.transparenttextures.com/patterns/cream-paper.png')] bg-[#FDFBF7] dark:bg-slate-900 print:bg-white print:p-0 print:overflow-visible">
                
                  {/* INICIO DEL TICKET ESTILO TÉRMICO */}
                  <div id="print-receipt" className="w-full max-w-[302px] print:max-w-none print:w-full bg-white shadow-md border border-gray-200 p-2 print:shadow-none print:border-none print:p-0 mx-auto rounded-lg">
                    <TicketReceipt
                      type={selectedVenta.orden_relacionada && selectedVenta.estado !== 'Anulada' ? 'entrega_taller' : 'pos'}
                      storeName={tiendaInfo?.Nombre || 'SAIRTECH'}
                      propietario={tiendaInfo?.propietario}
                      rtn={tiendaInfo?.rtn}
                      direccion={tiendaInfo?.Direccion}
                      telefono={tiendaInfo?.Telefono}
                      telefono_secundario={tiendaInfo?.telefono_secundario}
                      facebook={tiendaInfo?.facebook}
                      correo_electronico={tiendaInfo?.correo_electronico}
                      ticketTitle={
                        selectedVenta.estado === 'Anulada'
                          ? 'VENTA ANULADA'
                          : selectedVenta.orden_relacionada
                            ? 'COMPROBANTE DE ENTREGA'
                            : 'COMPROBANTE DE VENTA'
                      }
                      numeroOrden={
                        selectedVenta.orden_relacionada
                          ? selectedVenta.orden_relacionada.id_orden
                          : selectedVenta.id_venta
                      }
                      numeroVenta={selectedVenta.orden_relacionada ? selectedVenta.id_venta : undefined}
                      equipo={selectedVenta.orden_relacionada?.equipo}
                      imeiSerie={selectedVenta.orden_relacionada?.imei_serie}
                      sintomas={selectedVenta.orden_relacionada?.problema}
                      trabajoRealizado={selectedVenta.orden_relacionada?.trabajo_realizado}
                      abonoPrevio={0}
                      fecha={new Date(selectedVenta.fecha_venta).toLocaleString('es-HN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      cajero={selectedVenta.cajero}
                      cliente={selectedVenta.cliente?.nombre_completo || 'CONSUMIDOR FINAL'}
                      metodoPago={selectedVenta.metodo_pago}
                      pagosMixtos={selectedVenta.pagos_mixtos}
                      items={[
                        ...(selectedVenta.detalles || []).map((d: any) => ({
                          cantidad: d.cantidad,
                          descripcion: d.descripcion,
                          precio_unitario: d.cantidad > 0 ? (d.subtotal / d.cantidad) : d.subtotal,
                          subtotal: d.subtotal,
                          es_insumo: Boolean(
                            d.subtotal === 0 &&
                            selectedVenta.orden_relacionada &&
                            !d.descripcion?.toUpperCase().includes('[TALLER]')
                          )
                        })),
                        ...(selectedVenta.orden_relacionada ? [{
                          cantidad: 1,
                          descripcion: `ORDEN REP. #${selectedVenta.orden_relacionada.id_orden} - ${selectedVenta.orden_relacionada.equipo || ''}`,
                          precio_unitario: 0,
                          subtotal: 0,
                          es_insumo: true
                        }] : [])
                      ]}
                      subtotal={selectedVenta.total}
                      isv={0}
                      total={selectedVenta.total}
                      politicasGarantia={tiendaInfo?.politicas_garantia}
                      mensajeFinal={
                        selectedVenta.orden_relacionada
                          ? (tiendaInfo?.mensaje_ticket_taller || tiendaInfo?.mensaje_ticket_pos || "¡Gracias por su preferencia!")
                          : (tiendaInfo?.mensaje_ticket_pos || "¡Gracias por su preferencia!")
                      }
                    />
                  </div>
                  {/* FIN DEL TICKET TÉRMICO */}

                  <div className="mt-8 w-full max-w-[320px] print:hidden">
                    <button 
                      onClick={handlePrint}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-lg py-4 rounded-xl shadow-lg hover:shadow-emerald-500/50 transition-all hover:scale-105 active:scale-95 flex items-center justify-center gap-3 mb-3 cursor-pointer"
                    >
                      <Printer size={24} />
                      REIMPRIMIR TICKET
                    </button>

                  {selectedVenta.estado !== 'Anulada' && selectedVenta.metodo_pago !== 'Credito' && selectedVenta.metodo_pago !== 'Crédito' && (
                    <button 
                      onClick={() => setShowCambiarMetodoModal(true)}
                      className="w-full bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500 hover:text-white text-amber-500 dark:text-amber-400 font-bold text-sm py-3 rounded-xl transition-all flex items-center justify-center gap-2 mb-2 cursor-pointer shadow-sm hover:shadow-amber-500/20"
                    >
                      <CreditCard size={18} />
                      CORREGIR MÉTODO DE PAGO
                    </button>
                  )}

                  {selectedVenta.estado !== 'Anulada' && (
                    <button 
                      onClick={() => setShowAnularModal(true)}
                      className="w-full bg-red-600/10 border border-red-500/20 hover:bg-red-600 hover:text-white text-red-500 font-bold text-sm py-3 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Ban size={18} />
                      ANULAR VENTA
                    </button>
                  )}
                </div>
                
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-foreground-muted p-12 text-center print:hidden">
                <Receipt size={64} className="mb-4 opacity-20" />
                <p>Selecciona un ticket a la izquierda para ver su previsualización.</p>
              </div>
            )}
          </div>
        </div>

      </div>

      {showAnularModal && selectedVenta && (
        <AnularVentaModal 
          venta={selectedVenta}
          onClose={() => setShowAnularModal(false)}
          onSuccess={() => {
            setShowAnularModal(false);
            loadRecibos();
          }}
        />
      )}

      {showCambiarMetodoModal && selectedVenta && (
        <CambiarMetodoPagoModal 
          venta={selectedVenta}
          onClose={() => setShowCambiarMetodoModal(false)}
          onSuccess={() => {
            setShowCambiarMetodoModal(false);
            loadRecibos();
          }}
        />
      )}
    </div>
  );
}
