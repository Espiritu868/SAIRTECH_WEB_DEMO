"use client";

import React, { useState, useEffect } from "react";
import { Printer, Save, Printer as PrinterIcon, MonitorSmartphone, LayoutTemplate, Shield, ChevronDown, ChevronUp } from "lucide-react";
import { PrintSettings, getPrintSettings, savePrintSettings, findPrinters, PrintMode, PaperWidth } from "@/lib/PrintService";
import { savePrintTemplates, getCategoriasPoliticas, saveCategoriaPolitica, saveNombreEtiqueta } from "./actions";
import TicketReceipt from "@/components/ui/TicketReceipt";
import Sticker from "@/components/ui/Sticker";
import { useStore } from "@/context/StoreContext";

export default function ImpresionesClient({ initialTiendas }: { initialTiendas: any[] }) {
  const { activeStoreId } = useStore();
  
  // ==================== ESTADOS DE DISPOSITIVO LOCAL ====================
  const [printSettings, setPrintSettings] = useState<PrintSettings>({ mode: 'BROWSER', receiptPrinter: '', stickerPrinter: '', paperWidth: '80mm' });
  const [availablePrinters, setAvailablePrinters] = useState<string[]>([]);
  const [isSearchingPrinters, setIsSearchingPrinters] = useState(false);
  const [isSavingLocal, setIsSavingLocal] = useState(false);
  const [labelCompanyName, setLabelCompanyName] = useState("SAIRTECH");

  useEffect(() => {
    setPrintSettings(getPrintSettings());
  }, []);

  const handleSaveLocal = async () => {
    setIsSavingLocal(true);
    savePrintSettings(printSettings);
    if (typeof window !== 'undefined') {
      localStorage.setItem('label_company_name', labelCompanyName);
    }
    if (tiendaActiva?.IdTienda) {
      await saveNombreEtiqueta(tiendaActiva.IdTienda, labelCompanyName);
    }
    setTimeout(() => {
      setIsSavingLocal(false);
      alert("Ajustes locales y nombre para etiquetas guardados correctamente");
    }, 400);
  };

  // ==================== ESTADOS DE PLANTILLAS ====================
  const [activeTab, setActiveTab] = useState<'POS' | 'TALLER' | 'ABONO' | 'STICKER_INV' | 'STICKER_KNIJICO' | 'STICKER_TALLER'>('POS');
  const [tiendaActiva, setTiendaActiva] = useState<any | null>(null);
  const [isSavingTemplates, setIsSavingTemplates] = useState(false);
  
  // Textareas state
  const [posMsg, setPosMsg] = useState("");
  const [tallerMsg, setTallerMsg] = useState("");
  const [abonoMsg, setAbonoMsg] = useState("");

  useEffect(() => {
    const savedLocal = typeof window !== 'undefined' ? localStorage.getItem('label_company_name') : null;
    const store = initialTiendas.find(t => t.IdTienda === activeStoreId) || initialTiendas[0];
    if (store) {
      setTiendaActiva(store);
      setPosMsg(store.mensaje_ticket_pos || store.mensaje_ticket || "¡Gracias por su compra!");
      setTallerMsg(store.mensaje_ticket_taller || "Revise sus políticas de garantía al reverso.");
      setAbonoMsg(store.mensaje_ticket_abono || "Conserve este comprobante.");
      setLabelCompanyName(store.nombre_etiqueta || savedLocal || "SAIRTECH");
    } else if (savedLocal) {
      setLabelCompanyName(savedLocal);
    } else {
      setLabelCompanyName("SAIRTECH");
    }
  }, [initialTiendas, activeStoreId]);

  const handleSaveTemplates = async () => {
    if (!tiendaActiva) return;
    setIsSavingTemplates(true);
    const res = await savePrintTemplates(tiendaActiva.IdTienda, {
      mensaje_ticket_pos: posMsg,
      mensaje_ticket_taller: tallerMsg,
      mensaje_ticket_abono: abonoMsg
    });
    setIsSavingTemplates(false);
    if (res.success) {
      alert("Plantillas guardadas para la sucursal");
    } else {
      alert("Error: " + res.error);
    }
  };

  // ==================== ESTADOS DE CATEGORIAS ====================
  const [categorias, setCategorias] = useState<any[]>([]);
  const [expandedCategoria, setExpandedCategoria] = useState<number | null>(null);
  const [savingCategoria, setSavingCategoria] = useState<number | null>(null);

  useEffect(() => {
    getCategoriasPoliticas().then(setCategorias);
  }, []);

  const handleSavePolicy = async (id_categoria: number, policy: string) => {
    setSavingCategoria(id_categoria);
    const res = await saveCategoriaPolitica(id_categoria, policy);
    setSavingCategoria(null);
    if (res.success) {
      alert("Política de categoría guardada exitosamente.");
    } else {
      alert("Error guardando política.");
    }
  };

  // Mock data para previsualizacion
  const getMockData = () => {
    const baseData = {
      storeName: labelCompanyName || tiendaActiva?.nombre_etiqueta || tiendaActiva?.Nombre || 'SAIRTECH',
      propietario: tiendaActiva?.propietario || '',
      rtn: tiendaActiva?.rtn || '0000-0000-000000',
      direccion: tiendaActiva?.Direccion || 'Dirección de Prueba',
      telefono: tiendaActiva?.Telefono || '0000-0000',
      telefono_secundario: tiendaActiva?.telefono_secundario || '',
      facebook: tiendaActiva?.facebook || '',
      instagram: tiendaActiva?.instagram || '',
      correo_electronico: tiendaActiva?.correo_electronico || '',
      fecha: new Date().toLocaleString('es-HN'),
      cajero: 'Admin',
      politicasGarantia: tiendaActiva?.politicas_garantia || ''
    };

    if (activeTab === 'POS') {
      return {
        ...baseData,
        type: 'pos' as const,
        ticketTitle: 'FACTURA POS',
        cliente: 'Consumidor Final',
        metodoPago: 'Efectivo',
        items: [{ cantidad: 1, descripcion: 'Teclado Mecánico', precio_unitario: 1200, subtotal: 1200 }],
        subtotal: 1200, isv: 0, total: 1200,
        mensajeFinal: posMsg
      };
    } else if (activeTab === 'TALLER') {
      return {
        ...baseData,
        type: 'taller' as const,
        ticketTitle: 'ORDEN DE SERVICIO',
        numeroOrden: 999,
        cliente: 'Juan Perez Garcia',
        equipo: 'SAMSUNG GALAXY S21 ULTRA',
        imeiSerie: '358901234567890',
        seguridad: 'Patrón: 1-4-7-8-9',
        sintomas: 'CAMBIO DE PANTALLA Y MANTENIMIENTO',
        observaciones: 'EQUIPO INGRESA CON RAYONES LEVES EN TAPA TRASERA Y BORDES',
        presupuestoEstimado: 850,
        costo: 850,
        mensajeFinal: tallerMsg
      };
    } else {
      return {
        ...baseData,
        type: 'abono' as const,
        ticketTitle: 'RECIBO DE ABONO',
        numeroOrden: 'CTA-104',
        cliente: 'Maria Gonzalez',
        metodoPago: 'Efectivo',
        saldoAnterior: 1500,
        montoAbonado: 500,
        saldoPendiente: 1000,
        abonoNota: 'Pago parcial en efectivo',
        mensajeFinal: abonoMsg
      };
    }
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black text-foreground flex items-center gap-3">
            <PrinterIcon size={32} className="text-cyan-500" />
            Central de Impresiones
          </h1>
          <p className="text-foreground-muted mt-1">Configura tus dispositivos locales y diseña los tickets globales.</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        
        {/* LADO IZQUIERDO: CONFIGURACIONES */}
        <div className="w-full lg:w-1/2 flex flex-col gap-6">
          
          {/* CONFIGURACIÓN LOCAL */}
          <div className="glass-panel p-6 rounded-2xl shadow-sm border border-[var(--surface-border)]">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-4 border-b border-[var(--surface-border)] pb-2">
              <MonitorSmartphone className="text-indigo-500" />
              Ajustes Locales (Esta PC)
            </h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-foreground mb-2">Modo de Impresión por Defecto</label>
                <select 
                  value={printSettings.mode}
                  onChange={(e) => setPrintSettings({ ...printSettings, mode: e.target.value as PrintMode })}
                  className="w-full bg-slate-100 dark:bg-slate-800 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-cyan-500"
                >
                  <option value="BROWSER">Modo Navegador (Diálogo estándar)</option>
                  <option value="PDF">Modo Archivo (Descargar PDF silencioso)</option>
                  <option value="QZTRAY">Modo QZ Tray (Impresión silenciosa al hardware)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold text-foreground mb-2">Ancho de Papel Térmico</label>
                <select 
                  value={printSettings.paperWidth || '80mm'}
                  onChange={(e) => setPrintSettings({ ...printSettings, paperWidth: e.target.value as PaperWidth })}
                  className="w-full bg-slate-100 dark:bg-slate-800 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-cyan-500 font-semibold"
                >
                  <option value="58mm">58mm (Estándar / Mini térmica - 48mm imprimible)</option>
                  <option value="80mm">80mm (Estándar grande / Rollos anchos - 72mm imprimible)</option>
                </select>
                <p className="text-xs text-foreground-muted mt-1">
                  {printSettings.paperWidth === '80mm' ? 'Configurado para papel ancho de 80mm (Epson TM-T20, etc.).' : 'Configurado para papel de 58mm (Xprinter 58, POS-58, etc.).'}
                </p>
              </div>

              {printSettings.mode === 'QZTRAY' && (
                <div className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-bold text-foreground">Puertos e Impresoras</label>
                    <button 
                      onClick={async () => {
                        setIsSearchingPrinters(true);
                        const printers = await findPrinters();
                        setAvailablePrinters(printers);
                        setIsSearchingPrinters(false);
                        if (printers.length === 0) alert("No se encontraron impresoras. Revise QZ Tray.");
                      }}
                      disabled={isSearchingPrinters}
                      className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-bold"
                    >
                      {isSearchingPrinters ? 'Buscando...' : 'Escanear QZ'}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground-muted mb-1">
                      Impresora de Recibos ({printSettings.paperWidth || '58mm'})
                    </label>
                    <select 
                      value={printSettings.receiptPrinter}
                      onChange={(e) => setPrintSettings({ ...printSettings, receiptPrinter: e.target.value })}
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">-- Seleccionar Impresora --</option>
                      {availablePrinters.map(p => <option key={p} value={p}>{p}</option>)}
                      {printSettings.receiptPrinter && !availablePrinters.includes(printSettings.receiptPrinter) && (
                        <option value={printSettings.receiptPrinter}>{printSettings.receiptPrinter} (Guardada)</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground-muted mb-1">Térmica Etiquetas (Stickers)</label>
                    <select 
                      value={printSettings.stickerPrinter}
                      onChange={(e) => setPrintSettings({ ...printSettings, stickerPrinter: e.target.value })}
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">-- Seleccionar Impresora --</option>
                      {availablePrinters.map(p => <option key={p} value={p}>{p}</option>)}
                      {printSettings.stickerPrinter && !availablePrinters.includes(printSettings.stickerPrinter) && (
                        <option value={printSettings.stickerPrinter}>{printSettings.stickerPrinter} (Guardada)</option>
                      )}
                    </select>
                  </div>

                  {/* Nombre exclusivo para etiquetas */}
                  <div className="pt-2 border-t border-[var(--surface-border)]">
                    <label className="block text-xs font-semibold text-foreground-muted mb-1">
                      Nombre de Empresa en Etiquetas (Stickers)
                    </label>
                    <input 
                      type="text"
                      maxLength={50}
                      value={labelCompanyName}
                      onChange={(e) => setLabelCompanyName(e.target.value)}
                      placeholder="Ej: SAIRTECH"
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-indigo-500 font-bold"
                    />
                    <p className="text-[10px] text-foreground-muted mt-1">
                      Nombre corto que aparecerá únicamente en el encabezado de las etiquetas térmicas. No afecta los recibos.
                    </p>
                  </div>
                </div>
              )}
              
              <button 
                onClick={handleSaveLocal}
                disabled={isSavingLocal}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-colors shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2"
              >
                <Save size={18} />
                Guardar Ajustes Locales
              </button>
            </div>
          </div>

          {/* PLANTILLAS GLOBALES */}
          <div className="glass-panel p-6 rounded-2xl shadow-sm border border-[var(--surface-border)] flex-1">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-4 border-b border-[var(--surface-border)] pb-2">
              <LayoutTemplate className="text-emerald-500" />
              Plantillas de Tickets (Global)
            </h2>
            
            <div className="flex flex-wrap gap-2 mb-4 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button 
                onClick={() => setActiveTab('POS')}
                className={`flex-1 min-w-[80px] py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${activeTab === 'POS' ? 'bg-white dark:bg-slate-700 shadow text-emerald-600 dark:text-emerald-400' : 'text-foreground-muted hover:text-foreground'}`}
              >
                POS
              </button>
              <button 
                onClick={() => setActiveTab('TALLER')}
                className={`flex-1 min-w-[80px] py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${activeTab === 'TALLER' ? 'bg-white dark:bg-slate-700 shadow text-emerald-600 dark:text-emerald-400' : 'text-foreground-muted hover:text-foreground'}`}
              >
                Taller
              </button>
              <button 
                onClick={() => setActiveTab('ABONO')}
                className={`flex-1 min-w-[80px] py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${activeTab === 'ABONO' ? 'bg-white dark:bg-slate-700 shadow text-emerald-600 dark:text-emerald-400' : 'text-foreground-muted hover:text-foreground'}`}
              >
                Abonos
              </button>
              <button 
                onClick={() => setActiveTab('STICKER_INV')}
                className={`flex-1 min-w-[80px] py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${activeTab === 'STICKER_INV' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-blue-400' : 'text-foreground-muted hover:text-foreground'}`}
              >
                Sticker Estandar
              </button>
              <button 
                onClick={() => setActiveTab('STICKER_KNIJICO')}
                className={`flex-1 min-w-[80px] py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${activeTab === 'STICKER_KNIJICO' ? 'bg-white dark:bg-slate-700 shadow text-orange-600 dark:text-orange-400' : 'text-foreground-muted hover:text-foreground'}`}
              >
                Sticker Knijico
              </button>
              <button 
                onClick={() => setActiveTab('STICKER_TALLER')}
                className={`flex-1 min-w-[80px] py-2 text-xs md:text-sm font-bold rounded-lg transition-all ${activeTab === 'STICKER_TALLER' ? 'bg-white dark:bg-slate-700 shadow text-purple-600 dark:text-purple-400' : 'text-foreground-muted hover:text-foreground'}`}
              >
                Sticker Taller
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-foreground mb-2">Mensaje / Pie de Página</label>
                {activeTab === 'POS' && (
                  <textarea 
                    value={posMsg}
                    onChange={e => setPosMsg(e.target.value)}
                    rows={3}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--surface-border)] rounded-lg p-3 text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="¡Gracias por su compra en SairTech!"
                  />
                )}
                {activeTab === 'TALLER' && (
                  <textarea 
                    value={tallerMsg}
                    onChange={e => setTallerMsg(e.target.value)}
                    rows={3}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--surface-border)] rounded-lg p-3 text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="Revise sus políticas de garantía..."
                  />
                )}
                {activeTab === 'ABONO' && (
                  <textarea 
                    value={abonoMsg}
                    onChange={e => setAbonoMsg(e.target.value)}
                    rows={3}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--surface-border)] rounded-lg p-3 text-sm focus:outline-none focus:border-emerald-500"
                    placeholder="Conserve este recibo como comprobante..."
                  />
                )}
              </div>

              <button 
                onClick={handleSaveTemplates}
                disabled={isSavingTemplates}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-colors shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
              >
                <Save size={18} />
                {isSavingTemplates ? 'Guardando...' : 'Guardar Plantilla'}
              </button>
            </div>
          </div>

          {/* POLÍTICAS DE GARANTÍA POR CATEGORÍA */}
          <div className="glass-panel p-6 rounded-2xl shadow-sm border border-[var(--surface-border)]">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-4 border-b border-[var(--surface-border)] pb-2">
              <Shield className="text-amber-500" />
              Políticas de Garantía por Categoría
            </h2>
            <p className="text-xs text-foreground-muted mb-4">
              Estos textos se imprimirán de forma independiente en la <strong>Póliza de Garantía</strong> cuando se venda un producto de la categoría correspondiente.
            </p>
            
            <div className="space-y-2 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
              {categorias.filter(c => c.solicitar_identificador).map(cat => (
                <div key={cat.id_categoria} className="border border-[var(--surface-border)] rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-900/50">
                  <button 
                    onClick={() => setExpandedCategoria(expandedCategoria === cat.id_categoria ? null : cat.id_categoria)}
                    className="w-full flex items-center justify-between p-4 hover:bg-[var(--surface)] transition-colors"
                  >
                    <span className="font-bold text-sm text-foreground">{cat.nombre_categoria}</span>
                    {expandedCategoria === cat.id_categoria ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  
                  {expandedCategoria === cat.id_categoria && (
                    <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--surface)]">
                      <label className="block text-xs font-bold text-foreground-muted mb-2 uppercase">Texto de la Póliza (Ej. 30 días, no cubre humedad)</label>
                      <textarea
                        defaultValue={cat.politicas_garantia || ""}
                        rows={4}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-[var(--surface-border)] rounded-lg p-3 text-sm focus:outline-none focus:border-amber-500 mb-3"
                        placeholder={`Redacta la política de garantía para la categoría ${cat.nombre_categoria}...`}
                        onChange={(e) => {
                          const updated = [...categorias];
                          const index = updated.findIndex(c => c.id_categoria === cat.id_categoria);
                          updated[index].politicas_garantia = e.target.value;
                          setCategorias(updated);
                        }}
                      />
                      <button 
                        onClick={() => handleSavePolicy(cat.id_categoria, cat.politicas_garantia || "")}
                        disabled={savingCategoria === cat.id_categoria}
                        className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2"
                      >
                        <Save size={16} />
                        {savingCategoria === cat.id_categoria ? 'Guardando...' : 'Guardar Política'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* LADO DERECHO: PREVISUALIZACION */}
        <div className="w-full lg:w-1/2 flex flex-col">
          <div className="glass-panel p-6 rounded-2xl shadow-sm border border-[var(--surface-border)] flex-1 flex flex-col items-center">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-6 border-b border-[var(--surface-border)] pb-2 w-full">
              {activeTab.startsWith('STICKER') ? 'Previsualización (Sticker 50x25mm)' : 'Previsualización (80mm)'}
            </h2>
            
            <div className="bg-slate-200 dark:bg-slate-800 p-8 rounded-xl w-full flex justify-center items-center overflow-auto shadow-inner min-h-[400px]">
              {activeTab.startsWith('STICKER') ? (
                <div className="print-label bg-white shadow-lg pointer-events-none flex justify-center items-center p-2">
                  {activeTab === 'STICKER_INV' && (
                    <Sticker 
                      barcodeValue="000000000934" 
                      description="LCD SAMSUNG A20E / A10E" 
                      location="VITRINA 2" 
                      type="estandar" 
                    />
                  )}
                  {activeTab === 'STICKER_KNIJICO' && (
                    <Sticker 
                      barcodeValue="KN-847291" 
                      description="PANTALLA IPHONE 11 PRO MAX" 
                      location="BODEGA 1" 
                      type="knijico" 
                    />
                  )}
                  {activeTab === 'STICKER_TALLER' && (
                    <Sticker 
                      barcodeValue="REP-1049" 
                      description="IPHONE 13 PRO MAX" 
                      orderNumber="1049" 
                      clientName="JUAN PEREZ GARCIA"
                      technician="CARLOS M."
                      password="1234"
                      problemDescription="Pantalla estrellada y la bateria no carga desde ayer en la tarde."
                      type="taller" 
                    />
                  )}
                </div>
              ) : (
                /* Contenedor simulando papel térmico */
                <div 
                  className="print-ticket bg-white shadow-xl pointer-events-none p-1 border border-slate-200 transition-all duration-300" 
                  style={{ width: printSettings.paperWidth === '80mm' ? '80mm' : '58mm', minHeight: '100mm' }}
                >
                  <TicketReceipt {...getMockData()} paperWidth={printSettings.paperWidth} />
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
