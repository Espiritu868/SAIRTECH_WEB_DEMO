"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Plus, Save, Printer, User, Shield, KeyRound, Check, X, Smartphone, Wrench } from "lucide-react";
import { getTiposMarcas, searchClientes, crearTipoEquipo, crearMarca, guardarIngreso, crearClienteRapido } from "./actions";
import { useStore } from "@/context/StoreContext";
import PatternLock from "@/components/ui/PatternLock";
import TicketReceipt from "@/components/ui/TicketReceipt";
import Sticker from "@/components/ui/Sticker";
import CrearClienteModal from "@/components/clientes/CrearClienteModal";
import { PrintSettings, getPrintSettings, printHTMLSilent, printHTMLBrowserClean, printLabelSilent, generatePDF, PrintMode } from "@/lib/PrintService";


// Interfaces
interface Cliente {
  id_cliente: number;
  nombre: string;
  apellido: string | null;
  numero_identidad: string | null;
  telefono: string | null;
}

interface Marca {
  id_marca: number;
  nombre_marca: string;
  id_tipo: number | null;
}

interface TipoEquipo {
  id_tipo: number;
  nombre_tipo: string;
  Marcas: Marca[];
}

export default function IngresoClient() {
  const router = useRouter();
  const { activeStoreId } = useStore();

  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [printSettings, setPrintSettings] = useState<PrintSettings | null>(null);

  useEffect(() => {
    setPrintSettings(getPrintSettings());
    cargarTiposYMarcas();
  }, []);

  const handlePrint = async () => {
    if (!receiptData) return;
    const currentSettings = getPrintSettings();
    setPrintSettings(currentSettings);
    
    if (currentSettings.mode === 'QZTRAY') {
      if (!currentSettings.receiptPrinter) {
        alert("No ha configurado una impresora térmica en los ajustes de QZ Tray");
        return;
      }
      const success = await printHTMLSilent(currentSettings.receiptPrinter, 'print-orden-taller');
      
      // Automate sticker label printing if configured
      if (success && currentSettings.stickerPrinter && receiptData) {
         const props = {
           type: 'taller' as const,
           orderNumber: receiptData.numeroOrden.toString(),
           clientName: receiptData.cliente,
           device: receiptData.equipo,
           technician: receiptData.cajero,
           password: receiptData.seguridad,
           problemDescription: receiptData.sintomas,
           barcodeValue: "",
           description: ""
         };
         await printLabelSilent(currentSettings.stickerPrinter, props, 1);
      }

      if (success) {
        setIsReceiptModalOpen(false);
      }
    } else if (currentSettings.mode === 'PDF') {
      await generatePDF('print-orden-taller', `Ticket_Orden_${receiptData.numeroOrden}.pdf`);
      setIsReceiptModalOpen(false);
    } else {
      await printHTMLBrowserClean('print-orden-taller');
      setIsReceiptModalOpen(false);
    }
  };
  
  // Datos Generales
  const [tipos, setTipos] = useState<TipoEquipo[]>([]);
  const [marcasFiltradas, setMarcasFiltradas] = useState<Marca[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Cliente
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<Cliente[]>([]);
  const [selectedClient, setSelectedClient] = useState<Cliente | null>(null);
  const [isClientSearchOpen, setIsClientSearchOpen] = useState(false);
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const searchTimeout = useRef<NodeJS.Timeout | null>(null);

  const performClientSearch = async (term: string) => {
    setClientQuery(term);
    setIsSearchingClient(true);
    const res = await searchClientes(term);
    setIsSearchingClient(false);
    if (res.success && res.data) {
      setClientResults(res.data);
    }
  };

  // Modal Crear Cliente
  const [isCreatingClient, setIsCreatingClient] = useState(false);

  const handleClientCreated = (cliente: any) => {
    selectClient(cliente as any);
    setIsCreatingClient(false);
    setIsClientSearchOpen(false);
  };

  // Formulario de Equipo
  const [formData, setFormData] = useState({
    id_tipo: "",
    id_marca: "",
    modelo: "",
    imei_serie: "",
    problema_reportado: "",
    trabajo_realizado: "",
    estado: "Recibido",
    tipo_seguridad: "Sin Clave", // Sin Clave, PIN, Patrón
    clave_texto: "",
    patron: [] as number[],
    costo: "0"
  });

  // Modal para agregar tipos/marcas
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"tipo" | "marca">("tipo");
  const [newItemName, setNewItemName] = useState("");
  const [isSavingItem, setIsSavingItem] = useState(false);
  
  // Patrón de Seguridad
  const [isDrawing, setIsDrawing] = useState(false);

  const cargarTiposYMarcas = async () => {
    setIsLoading(true);
    const res = await getTiposMarcas();
    if (res.success && res.data) {
      setTipos(res.data);
      if (formData.id_tipo) {
        const tipo = res.data.find((t: any) => t.id_tipo.toString() === formData.id_tipo);
        if (tipo) setMarcasFiltradas(tipo.Marcas);
      }
    }
    setIsLoading(false);
  };

  const handleClientSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value.toUpperCase();
    setClientQuery(q);
    
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    
    searchTimeout.current = setTimeout(async () => {
      setIsSearchingClient(true);
      const res = await searchClientes(q);
      if (res.success && res.data) {
        setClientResults(res.data);
      }
      setIsSearchingClient(false);
    }, 300);
  };

  const selectClient = (c: Cliente) => {
    setSelectedClient(c);
    setClientQuery("");
    setClientResults([]);
  };

  const deselectClient = () => {
    setSelectedClient(null);
  };

  const handleTipoChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const tipoId = e.target.value;
    setFormData({ ...formData, id_tipo: tipoId, id_marca: "" });
    const tipoObj = tipos.find(t => t.id_tipo.toString() === tipoId);
    if (tipoObj) {
      setMarcasFiltradas(tipoObj.Marcas);
    } else {
      setMarcasFiltradas([]);
    }
  };

  const handleCrearNuevoItem = async () => {
    if (!newItemName.trim()) return alert();
    
    setIsSavingItem(true);
    if (modalMode === "tipo") {
      const res = await crearTipoEquipo(newItemName);
      if (res.success) {
        alert();
        await cargarTiposYMarcas();
        setFormData({ ...formData, id_tipo: res.data!.id_tipo.toString() });
      } else {
        alert();
      }
    } else {
      if (!formData.id_tipo) {
        alert();
        setIsSavingItem(false);
        return;
      }
      const res = await crearMarca(newItemName, parseInt(formData.id_tipo));
      if (res.success) {
        alert();
        await cargarTiposYMarcas();
        setFormData({ ...formData, id_marca: res.data!.id_marca.toString() });
      } else {
        alert();
      }
    }
    
    setIsSavingItem(false);
    setModalOpen(false);
    setNewItemName("");
  };

  // Patrón Visual Logic
  const togglePatternDot = (num: number) => {
    if (formData.patron.includes(num)) return; // Ya está
    setFormData({ ...formData, patron: [...formData.patron, num] });
  };
  
  const resetPattern = () => setFormData(prev => ({ ...prev, patron: [] }));

  // Envío del Formulario
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [checkoutPassword, setCheckoutPassword] = useState("");

  const handleSave = () => {
    // Construir la cadena de seguridad
    let strSeguridad = formData.tipo_seguridad;
    if (formData.tipo_seguridad === "PIN/Texto") strSeguridad = `PIN: ${formData.clave_texto}`;
    if (formData.tipo_seguridad === "Patrón Visual") strSeguridad = `Patrón: ${formData.patron.join("-")}`;
    
    const dataToSave = { ...formData, id_cliente: selectedClient?.id_cliente, seguridad_dispositivo: strSeguridad };

    // Validaciones
    if (!selectedClient) return alert("Debe seleccionar un cliente");
    if (!dataToSave.modelo) return alert("Debe ingresar el modelo del equipo");
    if (!dataToSave.problema_reportado) return alert("Debe ingresar la falla o problema");
    
    setCheckoutPassword("");
    setIsAuthModalOpen(true);
  };

  const confirmSave = async () => {
    if (!checkoutPassword) return alert("Ingrese su contraseña");
    setIsAuthModalOpen(false);
    setIsSubmitting(true);

    // Construir la cadena de seguridad nuevamente
    let strSeguridad = formData.tipo_seguridad;
    if (formData.tipo_seguridad === "PIN/Texto") strSeguridad = `PIN: ${formData.clave_texto}`;
    if (formData.tipo_seguridad === "Patrón Visual") strSeguridad = `Patrón: ${formData.patron.join("-")}`;

    const submitData = {
      ...formData,
      id_cliente: selectedClient!.id_cliente,
      seguridad_dispositivo: strSeguridad,
      passwordValidacion: checkoutPassword
    };

    const res = await guardarIngreso(submitData, activeStoreId as number);
    
    if (res.success) {
      // Preparamos datos del ticket
      const orden = res.data!.orden;
      const equipo = res.data!.equipo;
      const cajeroName = res.data!.cajero || 'Técnico'; 
      
      const clienteNombreCompleto = [
        (equipo as any).Cliente?.nombre || selectedClient?.nombre || "",
        (equipo as any).Cliente?.apellido || selectedClient?.apellido || ""
      ]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      const marcaNombre = (equipo as any).Marca?.nombre_marca || "";
      const modeloNombre = equipo.modelo || formData.modelo || "";
      const equipoCompleto =
        marcaNombre && !modeloNombre.toUpperCase().startsWith(marcaNombre.toUpperCase())
          ? `${marcaNombre} ${modeloNombre}`.trim()
          : modeloNombre;

      setReceiptData({
        type: 'taller',
        storeName: res.data!.store?.Nombre || "Empresa",
        propietario: res.data!.store?.propietario,
        rtn: res.data!.store?.rtn,
        direccion: res.data!.store?.Direccion,
        telefono: res.data!.store?.Telefono,
        telefono_secundario: res.data!.store?.telefono_secundario,
        facebook: res.data!.store?.facebook,
        instagram: res.data!.store?.instagram,
        correo_electronico: res.data!.store?.correo_electronico,
        ticketTitle: 'ORDEN DE SERVICIO',
        numeroOrden: orden.id_orden,
        fecha: new Date().toLocaleString('es-HN'),
        cliente: clienteNombreCompleto || selectedClient?.nombre || "",
        clienteApellido: (equipo as any).Cliente?.apellido || selectedClient?.apellido || "",
        equipo: equipoCompleto,
        imeiSerie: equipo.imei_serie || formData.imei_serie || "N/A",
        seguridad: orden.seguridad_dispositivo,
        cajero: cajeroName,
        sintomas: orden.problema_reportado,
        observaciones: orden.trabajo_realizado || formData.trabajo_realizado || "",
        presupuestoEstimado: Number(orden.costo ?? formData.costo ?? 0),
        costo: Number(orden.costo ?? formData.costo ?? 0),
        politicasGarantia: res.data!.store?.politicas_garantia || '',
        mensajeFinal: res.data!.store?.mensaje_ticket_taller || ''
      });

      setIsReceiptModalOpen(true);
      
      setFormData({
        id_tipo: "",
        id_marca: "",
        modelo: "",
        imei_serie: "",
        problema_reportado: "",
        trabajo_realizado: "",
        estado: "Recibido",
        tipo_seguridad: "Sin Clave",
        clave_texto: "",
        patron: [],
        costo: "0"
      });
      setSelectedClient(null);
    } else {
      alert("Error al guardar la orden");
    }
    setIsSubmitting(false);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Recepción de Equipos</h1>
          <p className="text-foreground-muted mt-1">Ingreso al taller y asignación de ordenes</p>
        </div>
      </div>

      <form onSubmit={e => e.preventDefault()} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* COLUMNA IZQUIERDA: CLIENTE Y EQUIPO (5 columnas) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* SECCIÓN CLIENTE */}
          <div className="glass-panel p-6 rounded-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-foreground flex items-center"><User className="mr-2" size={20}/> 1. Cliente Asignado</h2>
              <button type="button" onClick={() => { setIsClientSearchOpen(true); performClientSearch(""); }} className="text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3 py-1.5 rounded-lg hover:bg-emerald-500/20 transition-colors font-bold">Buscar / Cambiar</button>
            </div>
            
            {selectedClient ? (
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 relative group">
                <button type="button" onClick={deselectClient} className="absolute top-2 right-2 text-foreground-muted hover:text-red-500 transition-colors">
                  <X size={20} />
                </button>
                <h3 className="font-bold text-lg text-emerald-600 dark:text-emerald-400">
                  {`${selectedClient.nombre || ""} ${selectedClient.apellido || ""}`.trim() || selectedClient.nombre}
                </h3>
                <p className="text-sm text-foreground-muted">ID: {selectedClient.numero_identidad || 'N/A'}</p>
                <p className="text-sm text-foreground-muted">Tel: {selectedClient.telefono || 'N/A'}</p>
              </div>
            ) : (
              <div className="bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-xl p-4 flex items-center gap-3">
                <div className="bg-[var(--surface-border)] p-3 rounded-lg text-foreground-muted">
                  <User size={24} />
                </div>
                <div>
                  <p className="font-bold text-foreground text-sm">Ningún cliente seleccionado</p>
                  <p className="text-xs text-foreground-muted">Seleccione un cliente para continuar.</p>
                </div>
              </div>
            )}
          </div>

          {/* SECCIÓN EQUIPO */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <h2 className="text-xl font-bold text-foreground mb-4 flex items-center"><Smartphone className="mr-2" size={20}/> 2. Equipo</h2>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-foreground-muted mb-2">Tipo de Equipo *</label>
                <div className="flex gap-2">
                  <select 
                    required
                    value={formData.id_tipo} 
                    onChange={handleTipoChange}
                    className="flex-1 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-primary outline-none"
                  >
                    <option value="">Seleccione...</option>
                    {tipos.map(t => <option key={t.id_tipo} value={t.id_tipo}>{t.nombre_tipo}</option>)}
                  </select>
                  <button type="button" onClick={() => { setModalMode("tipo"); setModalOpen(true); }} className="px-3 bg-[var(--surface-border)] hover:bg-primary/20 text-foreground-muted hover:text-primary rounded-lg transition-colors">
                    <Plus size={18} />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground-muted mb-2">Marca *</label>
                <div className="flex gap-2">
                  <select 
                    required
                    disabled={!formData.id_tipo}
                    value={formData.id_marca} 
                    onChange={e => setFormData({...formData, id_marca: e.target.value})}
                    className="flex-1 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-primary outline-none disabled:opacity-50"
                  >
                    <option value="">{formData.id_tipo ? "Seleccione..." : "Esperando tipo..."}</option>
                    {marcasFiltradas.map(m => <option key={m.id_marca} value={m.id_marca}>{m.nombre_marca}</option>)}
                  </select>
                  <button type="button" disabled={!formData.id_tipo} onClick={() => { setModalMode("marca"); setModalOpen(true); }} className="px-3 bg-[var(--surface-border)] hover:bg-primary/20 text-foreground-muted hover:text-primary rounded-lg transition-colors disabled:opacity-50">
                    <Plus size={18} />
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground-muted mb-2">Modelo Específico *</label>
              <input type="text" required value={formData.modelo} onChange={e => setFormData({...formData, modelo: e.target.value.toUpperCase()})} placeholder="Ej. Galaxy S21 Ultra" className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:border-primary outline-none" />
            </div>

            <div>
              <label className="block text-sm font-semibold text-foreground-muted mb-2">IMEI / Número de Serie</label>
              <input type="text" value={formData.imei_serie} onChange={e => setFormData({...formData, imei_serie: e.target.value.toUpperCase()})} placeholder="Opcional..." className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:border-primary outline-none" />
            </div>
          </div>
          
        </div>

        {/* COLUMNA DERECHA: DETALLES DE ORDEN (7 columnas) */}
        <div className="lg:col-span-7 space-y-6">
          
          <div className="glass-panel p-6 rounded-2xl h-full flex flex-col">
            <h2 className="text-xl font-bold text-foreground mb-6 flex items-center"><Wrench className="mr-2" size={20}/> 3. Detalles de Orden</h2>
            
            <div className="space-y-6 flex-1">
              <div>
                <label className="block text-sm font-semibold text-foreground-muted mb-2">Problema Reportado (Falla) *</label>
                <textarea 
                  required
                  value={formData.problema_reportado}
                  onChange={e => setFormData({...formData, problema_reportado: e.target.value.toUpperCase()})}
                  className="w-full h-24 resize-none bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg p-4 text-foreground focus:border-primary outline-none"
                  placeholder="Describa aquí la falla reportada por el cliente..."
                ></textarea>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground-muted mb-2">Observaciones de Ingreso / Trabajo Realizado</label>
                <textarea 
                  value={formData.trabajo_realizado}
                  onChange={e => setFormData({...formData, trabajo_realizado: e.target.value.toUpperCase()})}
                  className="w-full h-16 resize-none bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg p-3 text-foreground focus:border-primary outline-none"
                  placeholder="Detalles estéticos, rayones, piezas faltantes..."
                ></textarea>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 rounded-xl border border-[var(--surface-border)] bg-slate-50 dark:bg-black/10">
                {/* SEGURIDAD */}
                <div>
                  <label className="block text-sm font-bold text-foreground mb-3 flex items-center"><Shield className="mr-2 text-primary" size={16}/> Seguridad de Dispositivo</label>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {["Sin Clave", "PIN/Texto", "Patrón Visual"].map(tipo => (
                      <button 
                        key={tipo} type="button" 
                        onClick={() => setFormData({...formData, tipo_seguridad: tipo})}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${formData.tipo_seguridad === tipo ? 'bg-primary text-white' : 'bg-[var(--surface-border)] text-foreground-muted hover:text-foreground'}`}
                      >
                        {tipo}
                      </button>
                    ))}
                  </div>

                  {formData.tipo_seguridad === "PIN/Texto" && (
                    <div className="animate-in fade-in slide-in-from-top-2">
                      <input type="text" value={formData.clave_texto} onChange={e => setFormData({...formData, clave_texto: e.target.value.toUpperCase()})} placeholder="Ej. 1234 o Mypassword" className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:border-primary outline-none" />
                    </div>
                  )}

                  {formData.tipo_seguridad === "Patrón Visual" && (
                    <div className="animate-in fade-in slide-in-from-top-2 flex flex-col items-center">
                      <PatternLock 
                        pattern={formData.patron} 
                        onChange={(patron) => setFormData(prev => ({...prev, patron}))} 
                      />
                      <div className="flex justify-between w-full max-w-[140px] mt-4">
                        <span className="text-xs font-bold text-primary">{formData.patron.join(" - ")}</span>
                        <button type="button" onClick={resetPattern} className="text-xs text-red-500 hover:underline">Borrar</button>
                      </div>
                    </div>
                  )}
                </div>

                {/* ESTADO Y COSTO ESTIMADO */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-foreground mb-2">Estado Inicial</label>
                    <select 
                      value={formData.estado} onChange={e => setFormData({...formData, estado: e.target.value})}
                      className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-primary outline-none font-medium"
                    >
                      <option value="Recibido">Recibido (En Espera)</option>
                      <option value="En Revisión">En Revisión</option>
                      <option value="Cotizado">Cotizado (Esperando Conf.)</option>
                      <option value="Aprobado">Aprobado (En Reparación)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-foreground mb-2">Presupuesto Estimado (L.)</label>
                    <input 
                      type="number" min="0" step="0.01" 
                      value={formData.costo} onChange={e => setFormData({...formData, costo: e.target.value})}
                      className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:border-primary outline-none text-xl font-bold font-mono" 
                    />
                  </div>
                </div>

              </div>
            </div>

            {/* BOTÓN FINAL */}
            <div className="mt-8">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSubmitting || !selectedClient || !formData.id_tipo || !formData.id_marca || !formData.modelo || !formData.problema_reportado}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold text-lg flex items-center justify-center shadow-lg shadow-emerald-500/25 transition-all transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-70 disabled:hover:scale-100"
              >
                {isSubmitting ? (
                  <div className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <><Printer className="mr-2" size={24}/> Guardar e Imprimir Orden</>
                )}
              </button>
            </div>
            
          </div>
        </div>

      </form>

      {/* Modal Autorización */}
      {isAuthModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 mb-2">
                <Shield size={32} />
              </div>
              <h2 className="text-xl font-bold text-foreground">Autorización Requerida</h2>
              <p className="text-sm text-foreground-muted mb-2">Ingresa tu contraseña de sistema para registrar este equipo.</p>
              
              <input 
                type="password"
                autoFocus
                value={checkoutPassword}
                onChange={e => setCheckoutPassword(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') confirmSave();
                }}
                className="w-full bg-white/60 dark:bg-black/60 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-center text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                placeholder="••••••••"
              />

              <div className="flex gap-2 w-full mt-4">
                <button 
                  onClick={() => setIsAuthModalOpen(false)}
                  className="flex-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={confirmSave}
                  disabled={!checkoutPassword}
                  className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-blue-500/20"
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isReceiptModalOpen && receiptData && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in print-container-wrapper">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden no-print">
            <div className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-500 mb-2">
                <Printer size={32} />
              </div>
              <h2 className="text-xl font-bold text-cyan-500">Orden Creada Exitosamente</h2>
              <p className="text-sm text-foreground-muted mb-2">¿Desea imprimir la orden de servicio?</p>
              
              <div className="flex gap-2 w-full mt-4">
                <button 
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="flex-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
                >
                  No, gracias
                </button>
                <button 
                  onClick={handlePrint}
                  className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-cyan-500/20"
                >
                  Imprimir Orden
                </button>
              </div>
            </div>
          </div>
          
          <div id="print-orden-taller" className="print-ticket hidden print:block">
             <TicketReceipt {...receiptData} />
          </div>
        </div>
      )}

      {/* Modal Crear Cliente */}
      <CrearClienteModal
        isOpen={isCreatingClient}
        onClose={() => setIsCreatingClient(false)}
        onSuccess={handleClientCreated}
        colorScheme="blue"
      />

      {/* Modal Crear Tipo/Marca */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 border-t border-primary/30 shadow-2xl">
            <h3 className="text-xl font-bold text-foreground mb-4">
              {modalMode === "tipo" ? "Nuevo Tipo de Equipo" : "Nueva Marca"}
            </h3>
            {modalMode === "marca" && (
              <p className="text-sm text-foreground-muted mb-4">Agregando marca para el tipo actual.</p>
            )}
            
            <input 
              type="text" 
              autoFocus
              value={newItemName}
              onChange={e => setNewItemName(e.target.value.toUpperCase())}
              placeholder="Ej. Consola, Tablet, Huawei..."
              className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:border-primary outline-none mb-6"
            />
            
            <div className="flex justify-end gap-3">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg text-foreground-muted hover:bg-[var(--surface-border)] transition-colors font-medium">Cancelar</button>
              <button 
                onClick={handleCrearNuevoItem} 
                disabled={isSavingItem || !newItemName.trim()}
                className="px-6 py-2 rounded-lg bg-primary hover:bg-blue-600 text-white font-medium shadow-lg shadow-primary/20 disabled:opacity-50 transition-colors"
              >
                {isSavingItem ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUSCAR CLIENTE */}
      {isClientSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl h-[70vh] flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><User className="text-emerald-500"/> Seleccionar Cliente</h2>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setIsClientSearchOpen(false); setIsCreatingClient(true); }} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors font-bold text-sm">Nuevo Cliente</button>
                <button onClick={() => setIsClientSearchOpen(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
              </div>
            </div>
            
            <div className="p-4 border-b border-[var(--surface-border)]">
              <div className="relative">
                <Search className="absolute left-4 top-3.5 text-foreground-muted" size={20}/>
                <input 
                  type="text" 
                  value={clientQuery}
                  onChange={handleClientSearch}
                  placeholder="Buscar por nombre, identidad o teléfono..."
                  className="w-full bg-white dark:bg-black/50 border-2 border-emerald-500/30 rounded-xl pl-12 pr-4 py-3 text-foreground focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {isSearchingClient ? (
                <div className="text-center p-12 text-foreground-muted">Buscando clientes...</div>
              ) : clientResults.length === 0 ? (
                <div className="text-center p-12 text-foreground-muted">No se encontraron clientes para "{clientQuery}"</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {clientResults.map(c => (
                    <button 
                      key={c.id_cliente} 
                      type="button"
                      onClick={() => { 
                        selectClient(c);
                        setIsClientSearchOpen(false);
                      }}
                      className="bg-white dark:bg-black/20 border border-[var(--surface-border)] rounded-xl p-4 flex justify-between items-center hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-colors text-left"
                    >
                      <div>
                        <p className="font-bold text-foreground">
                          {`${c.nombre || ""} ${c.apellido || ""}`.trim() || c.nombre}
                        </p>
                        <div className="flex gap-4 mt-1">
                          <p className="text-xs text-foreground-muted">{c.numero_identidad ? `ID: ${c.numero_identidad}` : 'Sin ID'}</p>
                          <p className="text-xs text-foreground-muted">{c.telefono ? `Tel: ${c.telefono}` : 'Sin Tel'}</p>
                        </div>
                      </div>
                      <div className="text-emerald-500 font-bold">Seleccionar</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}



    </div>
  );
}
