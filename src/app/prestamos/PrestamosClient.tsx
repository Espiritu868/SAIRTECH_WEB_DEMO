"use client";

import React, { useState, useEffect } from "react";
import { useStore } from "@/context/StoreContext";
import { 
  CreditCard, Search, ArrowRight, WalletCards, 
  CheckCircle2, Clock, User, Banknote, Calendar, History,
  Printer, PlusCircle, Edit2, Trash2
} from "lucide-react";
import { getPrestamos, registrarAbono, registrarAbonoGlobal, crearPrestamoManual, getPersonasParaPrestamo, eliminarPrestamo, actualizarClientePrestamo } from "./actions";
import TicketReceipt from "@/components/ui/TicketReceipt";
import { printHTMLSilent, printHTMLBrowserClean, getPrintSettings, generatePDF } from "@/lib/PrintService";

export default function PrestamosClient() {
  const { activeStoreId } = useStore();
  const [userId, setUserId] = useState<number>(0);
  const [currentUserName, setCurrentUserName] = useState<string>("Caja");
  const [prestamos, setPrestamos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"Pendiente" | "Pagado">("Pendiente");
  const [searchTerm, setSearchTerm] = useState("");

  const [selectedPrestamo, setSelectedPrestamo] = useState<any | null>(null);
  const [abonoMonto, setAbonoMonto] = useState("");
  const [abonoNota, setAbonoNota] = useState("");
  const [metodoPagoAbono, setMetodoPagoAbono] = useState<"Efectivo" | "Transferencia" | "Tarjeta">("Efectivo");
  const [ingresarACaja, setIngresarACaja] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Abono Global
  const [showGlobalModal, setShowGlobalModal] = useState(false);
  const [globalType, setGlobalType] = useState<"cliente" | "usuario">("cliente");
  const [globalId, setGlobalId] = useState("");
  const [globalMonto, setGlobalMonto] = useState("");
  const [globalNota, setGlobalNota] = useState("");
  const [globalMetodoPago, setGlobalMetodoPago] = useState<"Efectivo" | "Transferencia" | "Tarjeta">("Efectivo");
  const [deudaTotalPendiente, setDeudaTotalPendiente] = useState(0);

  // Filtros de fecha
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");

  // Préstamo Manual
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualType, setManualType] = useState<"cliente" | "usuario">("cliente");
  const [manualId, setManualId] = useState("");
  const [manualMonto, setManualMonto] = useState("");
  const [manualConcepto, setManualConcepto] = useState("");
  const [manualPass, setManualPass] = useState("");
  const [listaClientes, setListaClientes] = useState<any[]>([]);
  const [listaUsuarios, setListaUsuarios] = useState<any[]>([]);
  const [storeInfo, setStoreInfo] = useState<any>(null);

  // Client Search Modal
  const [clientSearchTarget, setClientSearchTarget] = useState<'manual' | 'global' | 'edit' | null>(null);
  const [editPrestamoId, setEditPrestamoId] = useState<number | null>(null);
  const [editPrestamoType, setEditPrestamoType] = useState<"cliente" | "usuario">("cliente");
  const [clientSearchTerm, setClientSearchTerm] = useState("");

  // Estado de Impresión
  const [printData, setPrintData] = useState<any>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printSettings, setPrintSettings] = useState<any>(null);

  // Notification / Toast
  const [notification, setNotification] = useState<{message: string, type: 'error' | 'success'} | null>(null);

  const showToast = (message: string, type: 'error' | 'success' = 'error') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        const uid = Number(d?.user?.userId || d?.user?.id_usuario || d?.user?.id || 0);
        if (uid > 0) setUserId(uid);
        if (d?.user?.usuario) setCurrentUserName(d.user.usuario);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeStoreId) {
      loadData();
      loadPersonas();
      setPrintSettings(getPrintSettings());
    }
  }, [activeStoreId]);

  useEffect(() => {
    if (printData && !isPrinting) {
      triggerPrint();
    }
  }, [printData]);

  const triggerPrint = async () => {
    if (!printData) return;
    setIsPrinting(true);
    
    setTimeout(async () => {
      try {
        const currentSettings = getPrintSettings();
        setPrintSettings(currentSettings);
        if (currentSettings?.mode === 'QZTRAY' && currentSettings.receiptPrinter) {
           await printHTMLSilent(currentSettings.receiptPrinter, 'print-recibo-prestamo');
        } else if (currentSettings?.mode === 'PDF') {
           await generatePDF('print-recibo-prestamo', `Documento_${Date.now()}.pdf`);
        } else {
           await printHTMLBrowserClean('print-recibo-prestamo');
        }
      } catch (error) {
        console.error("Error al imprimir:", error);
      }
      setIsPrinting(false);
      setPrintData(null);
    }, 350);
  };

  const loadPersonas = async () => {
    const res = await getPersonasParaPrestamo();
    if (res.success && res.data) {
      setListaClientes(res.data.clientes);
      setListaUsuarios(res.data.usuarios);
    }
  };

  const loadData = async () => {
    setLoading(true);
    const res = await getPrestamos(Number(activeStoreId));
    if (res.success) {
      setPrestamos(res.data || []);
      if (res.store) setStoreInfo(res.store);
    } else {
      showToast(res.error || "Error", 'error');
    }
    setLoading(false);
  };

  const handleAbonar = async () => {
    if (!selectedPrestamo) return;
    const monto = Number(abonoMonto);
    if (monto <= 0) return showToast("Ingrese un monto válido");
    if (monto > Number(selectedPrestamo.saldo_pendiente)) return showToast("El monto supera el saldo pendiente");

    setIsSubmitting(true);
    const res = await registrarAbono(
      selectedPrestamo.id_prestamo,
      monto,
      abonoNota,
      userId,
      Number(activeStoreId),
      ingresarACaja,
      metodoPagoAbono
    );
    setIsSubmitting(false);

    if (res.success) {
      setPrintData({
        type: 'abono',
        storeName: storeInfo?.Nombre || 'Sairtech',
        propietario: storeInfo?.propietario,
        rtn: storeInfo?.rtn,
        direccion: storeInfo?.Direccion,
        telefono: storeInfo?.Telefono,
        telefono_secundario: storeInfo?.telefono_secundario,
        facebook: storeInfo?.facebook,
        instagram: storeInfo?.instagram,
        correo_electronico: storeInfo?.correo_electronico,
        ticketTitle: 'RECIBO DE ABONO',
        fecha: new Date().toLocaleString(),
        cajero: currentUserName,
        autorizador: selectedPrestamo.UsuarioRegistra?.usuario ? `@${selectedPrestamo.UsuarioRegistra.usuario}` : undefined,
        cliente: selectedPrestamo.id_cliente 
          ? `${selectedPrestamo.Cliente?.nombre || ''} ${selectedPrestamo.Cliente?.apellido || ''}`
          : `${selectedPrestamo.UsuarioDeudor?.usuario || ''} $`,
        saldoAnterior: Number(selectedPrestamo.saldo_pendiente),
        montoAbonado: monto,
        saldoPendiente: Number(selectedPrestamo.saldo_pendiente) - monto,
        abonoNota: abonoNota
      });

      setAbonoMonto("");
      setAbonoNota("");
      setMetodoPagoAbono("Efectivo");
      setIngresarACaja(true);
      setSelectedPrestamo(null);
      loadData();
    } else {
      showToast(res.error || "Error", 'error');
    }
  };

  useEffect(() => {
    if (globalId && globalType) {
      // Calculate total debt for selected user
      const pendientes = prestamos.filter(p => p.estado === 'Pendiente' && 
        (globalType === 'cliente' ? p.id_cliente?.toString() === globalId : p.id_usuario_deudor?.toString() === globalId)
      );
      const total = pendientes.reduce((sum, p) => sum + Number(p.saldo_pendiente), 0);
      setDeudaTotalPendiente(total);
    } else {
      setDeudaTotalPendiente(0);
    }
  }, [globalId, globalType, prestamos]);

  const handleAbonoGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalId) return showToast("Seleccione un destinatario");
    const monto = Number(globalMonto);
    if (monto <= 0) return showToast("Monto inválido");
    if (monto > deudaTotalPendiente) return showToast("El monto no puede ser mayor que la deuda total pendiente.");

    setIsSubmitting(true);
    const res = await registrarAbonoGlobal(
      Number(activeStoreId),
      globalType,
      Number(globalId),
      monto,
      globalNota,
      userId,
      globalMetodoPago
    );
    setIsSubmitting(false);

    if (res.success) {
      showToast("Abono global registrado correctamente y el dinero ha ingresado a caja.", 'success');
      setShowGlobalModal(false);
      setGlobalMonto("");
      setGlobalNota("");
      setGlobalId("");
      setGlobalMetodoPago("Efectivo");
      loadData();
    } else {
      showToast(res.error || "Error", 'error');
    }
  };

  const handleCrearManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualId) return showToast("Seleccione un destinatario");
    if (Number(manualMonto) <= 0) return showToast("Monto inválido");
    
    setIsSubmitting(true);
    const res = await crearPrestamoManual({
      storeId: Number(activeStoreId),
      idUsuarioRegistra: userId,
      type: manualType,
      idDeudor: Number(manualId),
      monto: Number(manualMonto),
      concepto: manualConcepto,
      passwordFirma: manualPass
    });
    setIsSubmitting(false);

    if (res.success) {
      setPrintData({
        type: 'pagare',
        storeName: storeInfo?.Nombre || 'Sairtech',
        propietario: storeInfo?.propietario,
        rtn: storeInfo?.rtn,
        direccion: storeInfo?.Direccion,
        telefono: storeInfo?.Telefono,
        telefono_secundario: storeInfo?.telefono_secundario,
        facebook: storeInfo?.facebook,
        instagram: storeInfo?.instagram,
        correo_electronico: storeInfo?.correo_electronico,
        ticketTitle: manualConcepto || 'VALE O PRÉSTAMO',
        fecha: new Date().toLocaleString(),
        cajero: 'Caja',
        autorizador: `@Admin`, // Ideally this should be the current user
        cliente: manualId 
          ? (manualType === 'cliente' 
              ? (() => { const c = listaClientes.find(x => x.id_cliente.toString() === manualId); return c ? `${c.nombre} ${c.apellido}` : ''; })()
              : (() => { const u = listaUsuarios.find(x => x.id_usuario.toString() === manualId); return u ? `${u.nombre} ${u.apellido}` : ''; })()
            )
          : '',
        total: Number(manualMonto)
      });
      setShowManualModal(false);
      setManualMonto("");
      setManualConcepto("");
      setManualPass("");
      setManualId("");
      loadData();
    } else {
      showToast(res.error || "Error", 'error');
    }
  };

  const filteredPrestamos = prestamos.filter(p => {
    if (p.estado !== activeTab) return false;
    if (fechaInicio && new Date(p.fecha_creacion) < new Date(fechaInicio + "T00:00:00")) return false;
    if (fechaFin && new Date(p.fecha_creacion) > new Date(fechaFin + "T23:59:59")) return false;
    
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const nombreDeudor = p.id_cliente
        ? `${p.Cliente?.nombre || ''} ${p.Cliente?.apellido || ''}`.toLowerCase()
        : `${p.UsuarioDeudor?.usuario || ''} $`.toLowerCase();
      return nombreDeudor.includes(term);
    }
    return true;
  });

  if (loading) {
    return <div className="p-8 text-center text-foreground-muted animate-pulse">Cargando cuentas por cobrar...</div>;
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-foreground flex items-center gap-3">
            <CreditCard className="text-emerald-500" size={32} />
            Cuentas por Cobrar
          </h1>
          <p className="text-foreground-muted mt-1">Gestión de préstamos y créditos otorgados</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowGlobalModal(true)}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold uppercase tracking-wider transition-colors shadow-lg flex items-center gap-2"
          >
            <Banknote size={18} />
            Liquidación Múltiple
          </button>
          <button
            onClick={() => setShowManualModal(true)}
            className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold uppercase tracking-wider transition-colors shadow-lg flex items-center gap-2"
          >
            <PlusCircle size={18} />
            Nuevo Préstamo Manual
          </button>
        </div>
      </div>

      {/* FILTROS Y BUSQUEDA */}
      <div className="glass-panel p-4 rounded-2xl flex flex-col lg:flex-row gap-4 justify-between items-center">
        <div className="flex p-1 bg-slate-200 dark:bg-black/40 rounded-xl">
          <button
            onClick={() => setActiveTab("Pendiente")}
            className={`px-6 py-2 rounded-lg font-bold text-sm transition-colors flex items-center gap-2 ${
              activeTab === "Pendiente" ? "bg-amber-500 text-white shadow-lg" : "text-foreground-muted hover:text-foreground"
            }`}
          >
            <Clock size={16} /> Pendientes
          </button>
          <button
            onClick={() => setActiveTab("Pagado")}
            className={`px-6 py-2 rounded-lg font-bold text-sm transition-colors flex items-center gap-2 ${
              activeTab === "Pagado" ? "bg-emerald-500 text-white shadow-lg" : "text-foreground-muted hover:text-foreground"
            }`}
          >
            <CheckCircle2 size={16} /> Pagados
          </button>
        </div>
        
        <div className="flex flex-col md:flex-row gap-3 w-full lg:w-auto">
          <div className="flex gap-2 items-center">
            <span className="text-xs font-bold text-foreground-muted uppercase">Desde</span>
            <input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)} className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" />
            <span className="text-xs font-bold text-foreground-muted uppercase">Hasta</span>
            <input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)} className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" />
          </div>
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-2.5 text-foreground-muted" size={18} />
            <input
              type="text"
              placeholder="Buscar por nombre..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* LISTADO DE PRESTAMOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredPrestamos.length === 0 ? (
          <div className="col-span-full text-center p-12 text-foreground-muted bg-white/50 dark:bg-black/20 rounded-3xl border border-dashed border-[var(--surface-border)]">
            No se encontraron cuentas por cobrar en esta categoría.
          </div>
        ) : (
          filteredPrestamos.map((p) => {
            const esCliente = !!p.id_cliente;
            const nombre = esCliente
              ? `${p.Cliente?.nombre || ''} ${p.Cliente?.apellido || ''}`
              : `${p.UsuarioDeudor?.usuario || ''}`;
            const total = Number(p.total);
            const saldo = Number(p.saldo_pendiente);
            const pagado = total - saldo;
            const porcentaje = total > 0 ? (pagado / total) * 100 : 0;

            return (
              <div key={p.id_prestamo} className="glass-panel p-5 rounded-2xl border border-[var(--surface-border)] hover:border-emerald-500/50 transition-colors group flex flex-col relative overflow-hidden">
                {/* Fondo Progreso Visual */}
                <div 
                  className="absolute bottom-0 left-0 h-1 bg-emerald-500 transition-all duration-500" 
                  style={{ width: `${porcentaje}%` }}
                ></div>

                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl ${!esCliente ? 'bg-cyan-500/20 text-cyan-500' : 'bg-indigo-500/20 text-indigo-500'}`}>
                      <User size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground text-sm uppercase">{!esCliente ? 'Técnico' : 'Cliente'}</h3>
                      <p className="text-xs text-foreground-muted">{new Date(p.fecha_creacion).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <span className="text-xs font-black px-2 py-1 bg-slate-200 dark:bg-slate-800 rounded-md text-foreground">
                    #{p.id_prestamo}
                  </span>
                </div>

                <h2 className="text-lg font-black text-foreground mb-1 truncate" title={nombre}>{nombre}</h2>
                <div className="flex flex-col gap-0.5 mb-2">
                  <p className="text-xs text-foreground-muted font-bold truncate" title={p.concepto}>{p.concepto}</p>
                  {p.Venta?.Detalles_Venta && p.Venta.Detalles_Venta.length > 0 && (
                    <p className="text-[10px] text-foreground-muted/80 leading-tight line-clamp-2" title={p.Venta.Detalles_Venta.map((d: any) => `${d.cantidad}x ${d.descripcion}`).join(', ')}>
                      {p.Venta.Detalles_Venta.map((d: any) => `${d.cantidad}x ${d.descripcion}`).join(', ')}
                    </p>
                  )}
                </div>
                
                <div className="flex gap-4 mt-2 mb-6">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-foreground-muted">Total Préstamo</p>
                    <p className="font-bold text-foreground text-sm">L. {total.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-amber-500">Saldo Pendiente</p>
                    <p className="font-bold text-amber-600 dark:text-amber-400 text-lg leading-none mt-0.5">L. {saldo.toFixed(2)}</p>
                  </div>
                </div>

                <button 
                  onClick={() => setSelectedPrestamo(p)}
                  className={`mt-auto w-full py-2.5 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2 ${
                    activeTab === 'Pendiente' ? 'bg-emerald-500 hover:bg-emerald-400 text-white' : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground'
                  }`}
                >
                  {activeTab === 'Pendiente' ? 'Ver y Abonar' : 'Ver Detalles'} <ArrowRight size={16} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL DETALLE / ABONO */}
      {selectedPrestamo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl flex flex-col md:flex-row rounded-3xl shadow-2xl border border-[var(--surface-border)] overflow-hidden max-h-[90vh]">
            
            {/* Lado Izquierdo: Info y Formulario */}
            <div className="flex-1 p-6 md:p-8 flex flex-col bg-slate-50 dark:bg-black/40">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <p className="text-xs font-bold text-emerald-500 uppercase">Detalle de Préstamo #{selectedPrestamo.id_prestamo}</p>
                  <h2 className="text-xl font-black text-foreground mt-1 flex items-center gap-2">
                    {selectedPrestamo.id_cliente 
                      ? `${selectedPrestamo.Cliente?.nombre || ''} ${selectedPrestamo.Cliente?.apellido || ''}`
                      : `${selectedPrestamo.UsuarioDeudor?.usuario || ''} $`}
                    <button onClick={() => { setEditPrestamoId(selectedPrestamo.id_prestamo); setEditPrestamoType(selectedPrestamo.id_cliente ? 'cliente' : 'usuario'); setClientSearchTarget('edit'); }} className="text-blue-500 hover:text-blue-400 transition-colors p-1" title="Cambiar Cliente"><Edit2 size={16}/></button>
                    <button onClick={async () => {
                      if(window.confirm('¿Estás seguro de eliminar todo este préstamo y sus abonos? Esta acción no se puede deshacer.')) {
                        const res = await eliminarPrestamo(selectedPrestamo.id_prestamo);
                        if(res.success) {
                          showToast("Préstamo eliminado", "success");
                          setSelectedPrestamo(null);
                          loadData();
                        } else {
                          showToast(res.error || "Error al eliminar", "error");
                        }
                      }
                    }} className="text-red-500 hover:text-red-400 transition-colors p-1" title="Eliminar Préstamo"><Trash2 size={16}/></button>
                  </h2>
                  {selectedPrestamo.UsuarioRegistra && (
                    <p className="text-[10px] font-bold text-foreground-muted uppercase mt-1 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md inline-block">
                      Autorizado por: @{selectedPrestamo.UsuarioRegistra.usuario}
                    </p>
                  )}
                </div>
                <div className="text-right flex flex-col items-end">
                  <p className="text-xs text-foreground-muted uppercase font-bold">Total Préstamo</p>
                  <p className="font-bold text-foreground mb-2">L. {Number(selectedPrestamo.total).toFixed(2)}</p>
                  <button 
                    onClick={() => {
                      setPrintData({
                        type: 'estado_cuenta',
                        storeName: storeInfo?.Nombre || 'Sairtech',
                        propietario: storeInfo?.propietario,
                        rtn: storeInfo?.rtn,
                        direccion: storeInfo?.Direccion,
                        telefono: storeInfo?.Telefono,
                        telefono_secundario: storeInfo?.telefono_secundario,
                        facebook: storeInfo?.facebook,
                        instagram: storeInfo?.instagram,
                        correo_electronico: storeInfo?.correo_electronico,
                        ticketTitle: 'ESTADO DE CUENTA',
                          numeroOrden: selectedPrestamo.id_prestamo,
                        fecha: new Date().toLocaleString(),
                        cajero: 'Caja',
                        autorizador: selectedPrestamo.UsuarioRegistra?.usuario ? `@${selectedPrestamo.UsuarioRegistra.usuario}` : undefined,
                        cliente: selectedPrestamo.id_cliente 
                          ? `${selectedPrestamo.Cliente?.nombre || ''} ${selectedPrestamo.Cliente?.apellido || ''}`
                          : `${selectedPrestamo.UsuarioDeudor?.usuario || ''}`,
                        total: Number(selectedPrestamo.total),
                        saldoPendiente: Number(selectedPrestamo.saldo_pendiente),
                        abonosList: selectedPrestamo.Abonos?.map((a: any) => ({
                          fecha: new Date(a.fecha).toLocaleDateString(),
                          monto: Number(a.monto),
                          usuario: a.UsuarioRegistra?.usuario || 'Sistema',
                          nota: a.nota
                        })) || []
                      });
                    }}
                    className="flex items-center gap-1 text-xs font-bold bg-slate-200 dark:bg-slate-800 text-foreground px-3 py-1.5 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
                  >
                    <Printer size={12} /> Estado de Cuenta
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-black/60 border border-[var(--surface-border)] rounded-2xl p-6 flex flex-col items-center justify-center mb-6">
                <p className="text-sm font-bold text-foreground-muted uppercase tracking-widest mb-2">Saldo Pendiente</p>
                <p className={`text-4xl font-black ${selectedPrestamo.estado === 'Pagado' ? 'text-emerald-500' : 'text-amber-500'}`}>
                  L. {Number(selectedPrestamo.saldo_pendiente).toFixed(2)}
                </p>
                {selectedPrestamo.estado === 'Pagado' && (
                  <span className="mt-2 text-xs font-bold bg-emerald-500/20 text-emerald-500 px-3 py-1 rounded-full flex items-center gap-1">
                    <CheckCircle2 size={12}/> PRÉSTAMO LIQUIDADO
                  </span>
                )}
              </div>

              {selectedPrestamo.estado === 'Pendiente' && (
                <div className="space-y-4 mt-auto">
                  <h3 className="font-bold text-sm flex items-center gap-2"><WalletCards size={16}/> Registrar Nuevo Abono</h3>
                  <div>
                    <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Monto (L.)</label>
                    <input 
                      type="number" 
                      value={abonoMonto}
                      onChange={e => setAbonoMonto(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-bold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Nota Interna (Opcional)</label>
                    <input 
                      type="text" 
                      value={abonoNota}
                      onChange={e => setAbonoNota(e.target.value)}
                      placeholder="Ej. Transferencia Banco Atlántida"
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Método de Pago</label>
                    <select 
                      value={metodoPagoAbono}
                      onChange={e => setMetodoPagoAbono(e.target.value as any)}
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-bold focus:outline-none focus:border-emerald-500 appearance-none"
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Tarjeta">Tarjeta</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-3 bg-slate-100 dark:bg-black/30 p-3 rounded-lg border border-[var(--surface-border)] mt-2">
                    <input 
                      type="checkbox" 
                      id="cajaCheck"
                      checked={ingresarACaja}
                      onChange={e => setIngresarACaja(e.target.checked)}
                      className="w-5 h-5 rounded border-[var(--surface-border)] text-emerald-600 focus:ring-emerald-500 bg-white dark:bg-black cursor-pointer"
                    />
                    <label htmlFor="cajaCheck" className="text-sm font-bold text-foreground cursor-pointer select-none">
                      Ingresar dinero a la Caja Registradora
                    </label>
                  </div>
                  <div className="flex gap-2 pt-2 mt-2">
                    <button 
                      onClick={() => {
                        setSelectedPrestamo(null);
                        setIngresarACaja(true);
                        setMetodoPagoAbono("Efectivo");
                        setAbonoMonto("");
                        setAbonoNota("");
                      }}
                      className="flex-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
                    >
                      Cancelar
                    </button>
                    <button 
                      onClick={handleAbonar}
                      disabled={isSubmitting}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                    >
                      {isSubmitting ? "Procesando..." : "Confirmar Abono"}
                    </button>
                  </div>
                </div>
              )}
              {selectedPrestamo.estado === 'Pagado' && (
                <button 
                  onClick={() => setSelectedPrestamo(null)}
                  className="mt-auto w-full bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
                >
                  Cerrar Detalles
                </button>
              )}
            </div>

            {/* Lado Derecho: Historial de Abonos */}
            <div className="w-full md:w-80 bg-white dark:bg-[#0a0a0a] p-6 border-t md:border-t-0 md:border-l border-[var(--surface-border)] flex flex-col">
              <h3 className="font-bold text-sm flex items-center gap-2 mb-4 text-foreground">
                <History size={16} className="text-primary"/> Historial de Abonos
              </h3>
              
              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-4">
                {selectedPrestamo.Abonos?.length === 0 ? (
                  <p className="text-center text-sm text-foreground-muted mt-10">No hay abonos registrados.</p>
                ) : (
                  selectedPrestamo.Abonos?.map((abono: any) => (
                    <div key={abono.id_abono} className="relative pl-6 pb-4 border-l-2 border-emerald-500/30 last:border-0 last:pb-0">
                      <div className="absolute left-[-5px] top-1 w-2 h-2 rounded-full bg-emerald-500"></div>
                      <p className="font-black text-emerald-600 dark:text-emerald-400">L. {Number(abono.monto).toFixed(2)}</p>
                      {abono.nota && (
                        <p className="text-xs text-foreground-muted mt-1 italic">"{abono.nota}"</p>
                      )}
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-foreground-muted mt-1">
                        <Calendar size={10}/> {new Date(abono.fecha).toLocaleDateString()}
                      </div>
                      <p className="text-xs text-foreground mt-1 bg-[var(--surface-border)] p-2 rounded-md inline-block">
                        <span className="font-bold text-cyan-600 dark:text-cyan-400">@{abono.UsuarioRegistra?.usuario}</span>
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
            
          </div>
        </div>
      )}
      
      {/* MODAL NUEVO PRESTAMO MANUAL */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-md p-8 rounded-3xl shadow-2xl border border-[var(--surface-border)] relative">
            <h3 className="text-xl font-black text-emerald-400 mb-6 flex items-center gap-2">
              <PlusCircle size={24} />
              Nuevo Préstamo / Vale
            </h3>
            
            <form onSubmit={handleCrearManual} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground-muted uppercase mb-2">Destinatario</label>
                <div className="flex gap-2 mb-3">
                  <button type="button" onClick={() => { setManualType('cliente'); setManualId(''); }} className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${manualType === 'cliente' ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground'}`}>Cliente Externo</button>
                  <button type="button" onClick={() => { setManualType('usuario'); setManualId(''); }} className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${manualType === 'usuario' ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground'}`}>Técnico / Empleado</button>
                </div>
                
                <button 
                  type="button"
                  onClick={() => {
                    setClientSearchTerm('');
                    setClientSearchTarget('manual');
                  }}
                  className="w-full flex items-center justify-between bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-left font-bold focus:outline-none hover:border-emerald-500 transition-colors"
                >
                  <span className={manualId ? 'text-foreground' : 'text-foreground-muted font-normal'}>
                    {manualId 
                      ? (manualType === 'cliente' 
                          ? (() => { const c = listaClientes.find(x => x.id_cliente.toString() === manualId); return c ? `${c.nombre} ${c.apellido}` : ''; })()
                          : (() => { const u = listaUsuarios.find(x => x.id_usuario.toString() === manualId); return u ? `${u.nombre} ${u.apellido}` : ''; })()
                        )
                      : '-- Seleccionar Destinatario --'
                    }
                  </span>
                  <Search size={18} className="text-emerald-500" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Monto (L.)</label>
                <input 
                  type="number" step="0.01" value={manualMonto} onChange={e => setManualMonto(e.target.value)} required
                  placeholder="0.00"
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Concepto / Razón</label>
                <input 
                  type="text" value={manualConcepto} onChange={e => setManualConcepto(e.target.value)} required
                  placeholder="Ej. Vale de anticipo"
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Firma Autorizada (Contraseña)</label>
                <input 
                  type="password" value={manualPass} onChange={e => setManualPass(e.target.value)} required
                  placeholder="Contraseña del autorizador"
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex gap-2 pt-4">
                <button type="button" onClick={() => setShowManualModal(false)} className="flex-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors">Cancelar</button>
                <button type="submit" disabled={isSubmitting} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition-colors disabled:opacity-50">Crear Préstamo</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL BUSCAR CLIENTE / USUARIO */}
      {clientSearchTarget && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl h-[70vh] flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <User className="text-emerald-500"/> Seleccionar {(clientSearchTarget === 'manual' ? manualType : clientSearchTarget === 'edit' ? editPrestamoType : globalType) === 'cliente' ? 'Cliente' : 'Usuario'}
              </h2>
              <button onClick={() => setClientSearchTarget(null)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
            </div>
            
            <div className="p-4 border-b border-[var(--surface-border)]">
              <div className="relative">
                <Search className="absolute left-4 top-3.5 text-foreground-muted" size={20}/>
                <input 
                  type="text" 
                  autoFocus
                  value={clientSearchTerm}
                  onChange={e => setClientSearchTerm(e.target.value)}
                  placeholder="Buscar por nombre o identidad..."
                  className="w-full bg-white dark:bg-black/50 border-2 border-emerald-500/30 rounded-xl pl-12 pr-4 py-3 text-foreground focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
              <div className="flex flex-col gap-2">
                {((clientSearchTarget === 'manual' ? manualType : clientSearchTarget === 'edit' ? editPrestamoType : globalType) === 'cliente' ? listaClientes : listaUsuarios)
                  .filter(c => {
                    if (!clientSearchTerm) return true;
                    const term = clientSearchTerm.toLowerCase();
                    const nombre = c.nombre?.toLowerCase() || '';
                    const apellido = c.apellido?.toLowerCase() || '';
                    const ident = c.numero_identidad?.toLowerCase() || c.usuario?.toLowerCase() || '';
                    return nombre.includes(term) || apellido.includes(term) || ident.includes(term);
                  })
                  .map(c => (
                    <button 
                      key={c.id_cliente || c.id_usuario} 
                      type="button"
                      onClick={async () => { 
                        if (clientSearchTarget === 'manual') setManualId((c.id_cliente || c.id_usuario).toString());
                        else if (clientSearchTarget === 'global') setGlobalId((c.id_cliente || c.id_usuario).toString());
                        else if (clientSearchTarget === 'edit' && editPrestamoId) {
                           const res = await actualizarClientePrestamo(editPrestamoId, editPrestamoType, c.id_cliente || c.id_usuario);
                           if (res.success) {
                             showToast("Cliente actualizado", "success");
                             setSelectedPrestamo(null);
                             loadData();
                           } else {
                             showToast(res.error || "Error", "error");
                           }
                        }
                        setClientSearchTarget(null); 
                      }}
                      className="bg-white dark:bg-black/20 border border-[var(--surface-border)] rounded-xl p-4 flex justify-between items-center hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-colors text-left"
                    >
                      <div>
                        <p className="font-bold text-foreground">{c.nombre} {c.apellido}</p>
                        <p className="text-xs text-foreground-muted mt-1">{c.numero_identidad ? `ID: ${c.numero_identidad}` : c.usuario ? `@${c.usuario}` : ''}</p>
                      </div>
                      <div className="text-emerald-500 font-bold">Seleccionar</div>
                    </button>
                  ))
                }
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABONO GLOBAL MODAL */}
      {showGlobalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-blue-600 p-6 text-white text-center">
              <Banknote size={48} className="mx-auto mb-4 opacity-90" />
              <h2 className="text-2xl font-black uppercase tracking-wider">Liquidación Múltiple</h2>
              <p className="text-blue-100 mt-2 text-sm">Abona a múltiples cuentas pendientes de un solo deudor a la vez.</p>
            </div>
            <form onSubmit={handleAbonoGlobal} className="p-6 space-y-6">
              
              <div className="grid grid-cols-2 gap-4">
                <button type="button" onClick={() => { setGlobalType('cliente'); setGlobalId(""); }} className={`py-3 font-bold rounded-xl border-2 transition-all ${globalType === 'cliente' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'border-transparent bg-slate-100 dark:bg-white/5 text-foreground-muted hover:bg-slate-200 dark:hover:bg-white/10'}`}>
                  Cliente
                </button>
                <button type="button" onClick={() => { setGlobalType('usuario'); setGlobalId(""); }} className={`py-3 font-bold rounded-xl border-2 transition-all ${globalType === 'usuario' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'border-transparent bg-slate-100 dark:bg-white/5 text-foreground-muted hover:bg-slate-200 dark:hover:bg-white/10'}`}>
                  Usuario / Téc.
                </button>
              </div>

              <div>
                <label className="block text-sm font-bold text-foreground-muted mb-2">Seleccione el Deudor</label>
                <button 
                  type="button"
                  onClick={() => {
                    setClientSearchTerm('');
                    setClientSearchTarget('global');
                  }}
                  className="w-full flex items-center justify-between bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-left font-bold focus:outline-none hover:border-blue-500 transition-colors"
                >
                  <span className={globalId ? 'text-foreground' : 'text-foreground-muted font-normal'}>
                    {globalId 
                      ? (globalType === 'cliente' 
                          ? (() => { const c = listaClientes.find(x => x.id_cliente.toString() === globalId); return c ? `${c.nombre} ${c.apellido}` : ''; })()
                          : (() => { const u = listaUsuarios.find(x => x.id_usuario.toString() === globalId); return u ? `${u.usuario}` : ''; })()
                        )
                      : '-- Seleccionar --'
                    }
                  </span>
                  <Search size={18} className="text-blue-500" />
                </button>
              </div>

              <div>
                <label className="block text-sm font-bold text-foreground-muted mb-2">Método de Pago</label>
                <select 
                  value={globalMetodoPago}
                  onChange={e => setGlobalMetodoPago(e.target.value as any)}
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-bold focus:outline-none focus:border-blue-500 appearance-none"
                >
                  <option value="Efectivo">Efectivo</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Tarjeta">Tarjeta</option>
                </select>
              </div>

              {globalId && (
                <div className="bg-amber-100/50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl p-4 text-center">
                  <p className="text-sm font-bold text-amber-700 dark:text-amber-500 mb-1">Deuda Total Pendiente</p>
                  <p className="text-3xl font-black text-amber-600 dark:text-amber-400">L. {deudaTotalPendiente.toFixed(2)}</p>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-foreground-muted mb-2">Monto a Pagar (L.)</label>
                <input 
                  required
                  type="number" 
                  step="0.01"
                  min="0.01"
                  max={deudaTotalPendiente}
                  value={globalMonto}
                  onChange={e => setGlobalMonto(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-4 text-foreground text-2xl font-black focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-foreground-muted mt-2">El pago ingresará de forma íntegra a la caja activa.</p>
              </div>

              <div>
                <label className="block text-sm font-bold text-foreground-muted mb-2">Nota / Referencia (Opcional)</label>
                <input 
                  type="text" 
                  value={globalNota}
                  onChange={e => setGlobalNota(e.target.value)}
                  placeholder="Referencia de pago..."
                  className="w-full bg-slate-50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-3 pt-4 border-t border-[var(--surface-border)]">
                <button type="button" onClick={() => setShowGlobalModal(false)} className="flex-1 py-3 text-foreground font-bold hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={isSubmitting || deudaTotalPendiente <= 0} className="flex-[2] bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-blue-500/20 disabled:opacity-50 flex items-center justify-center gap-2">
                  {isSubmitting ? "Procesando..." : "Confirmar Liquidación"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RENDERIZADO OCULTO PARA IMPRESIÓN */}
      <div id="print-recibo-prestamo" className="print-ticket hidden print:block">
        {printData && <TicketReceipt {...printData} />}
      </div>

      {/* TOAST NOTIFICATION */}
      {notification && (
        <div className="fixed top-6 right-6 z-[200] animate-in slide-in-from-top-4 fade-in duration-300 shadow-2xl">
          <div className={`flex items-center gap-3 px-6 py-4 rounded-xl border ${notification.type === 'error' ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400' : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400'}`}>
            {notification.type === 'error' ? <PlusCircle className="rotate-45" size={24} /> : <CheckCircle2 size={24} />}
            <span className="font-bold text-sm">{notification.message}</span>
            <button onClick={() => setNotification(null)} className="ml-4 opacity-70 hover:opacity-100 transition-opacity">
              <PlusCircle className="rotate-45" size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
