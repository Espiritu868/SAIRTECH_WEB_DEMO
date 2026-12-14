"use client";

import React, { useState, useEffect } from "react";
import { useStore } from "@/context/StoreContext";
import { 
  Wallet, DollarSign, ArrowUpRight, ArrowDownRight, 
  Lock, Unlock, Activity, Plus, FileText, CheckCircle2,
  AlertTriangle, ShieldAlert, History, CreditCard, Loader2,
  Eye, EyeOff, ShieldCheck, X
} from "lucide-react";
import { 
  getCajaActiva, abrirCaja, cerrarCaja, forzarCierreCaja,
  getMovimientos, agregarMovimiento, getAlertasCaja, generarReporteCaja, obtenerHistorialCajas,
  getSessionUsuario, verificarPasswordCuadre
} from "./actions";
import { format } from "date-fns";
import { PrintSettings, getPrintSettings, printHTMLSilent, printHTMLBrowserClean, generatePDF } from "@/lib/PrintService";
import TicketReceipt, { TicketReceiptProps } from "@/components/ui/TicketReceipt";
import PinAuthModal from "@/components/ui/PinAuthModal";

interface UsuarioSession {
  id: number;
  usuario: string;
  rol: string | null;
  permisos: Record<string, boolean>;
}

interface CajaClientProps {
  initialUser?: UsuarioSession | null;
}

export default function CajaClient({ initialUser }: CajaClientProps = {}) {
  const { activeStoreId } = useStore();
  const [currentUser, setCurrentUser] = useState<UsuarioSession | null>(initialUser || null);
  const [caja, setCaja] = useState<any>(null);
  const [movimientos, setMovimientos] = useState<any[]>([]);
  const [alertas, setAlertas] = useState<{ordenesSinCobrar: number, prestamosPendientes: number} | null>(null);
  const [loading, setLoading] = useState(true);

  // Historial Cajas
  const [showHistorialModal, setShowHistorialModal] = useState(false);
  const [historialCajas, setHistorialCajas] = useState<any[]>([]);

  // Efectivo Esperado y Seguridad de Cuadre
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [isExpectedCashVisible, setIsExpectedCashVisible] = useState(false);
  const [passwordCuadre, setPasswordCuadre] = useState("");
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [usuarioRevelador, setUsuarioRevelador] = useState<string | null>(null);
  const [reporteVisual, setReporteVisual] = useState<string | null>(null);

  // Apertura
  const [montoInicial, setMontoInicial] = useState("");
  const [passAbrir, setPassAbrir] = useState("");
  
  // Movimiento Caja Chica
  const [showMovModal, setShowMovModal] = useState(false);
  const [movTipo, setMovTipo] = useState("EGRESO");
  const [movCategoria, setMovCategoria] = useState("Varios");
  const [movConcepto, setMovConcepto] = useState("");
  const [movMonto, setMovMonto] = useState("");
  const [passMov, setPassMov] = useState("");

  // Cierre
  const [showCierreModal, setShowCierreModal] = useState(false);
  const [montoReal, setMontoReal] = useState("");
  const [passCerrar, setPassCerrar] = useState("");

  // Estados de carga / bloqueo contra doble clic (Race Conditions)
  const [isSubmittingAbrir, setIsSubmittingAbrir] = useState(false);
  const [isSubmittingMov, setIsSubmittingMov] = useState(false);
  const [isSubmittingCerrar, setIsSubmittingCerrar] = useState(false);
  const [isSubmittingForzar, setIsSubmittingForzar] = useState(false);

  // Calculadora de Denominaciones
  const [denominaciones, setDenominaciones] = useState({
    b500: "", b100: "", b50: "", b20: "", b10: "", b5: "", b2: "", b1: "", monedas: ""
  });
  const [useCalculadora, setUseCalculadora] = useState(false);
  const [fondoFlotante, setFondoFlotante] = useState("");

  const [printSettings, setPrintSettings] = useState<PrintSettings | null>(null);
  const [printData, setPrintData] = useState<TicketReceiptProps | null>(null);

  useEffect(() => {
    setPrintSettings(getPrintSettings());
  }, []);

  const handleImprimirReporte = async (idCaja: number, isCierre: boolean = false) => {
    const res = await generarReporteCaja(idCaja);
    if (!res.success) {
      alert(res.error);
      return;
    }
    const { reporteText, configData, tiendaData, usuarioAbre } = res;
    
    const ticketProps: TicketReceiptProps = {
        type: "reporte_caja",
        storeName: configData?.nombre_empresa || tiendaData?.Nombre || "Empresa",
        rtn: configData?.rtn || "",
        direccion: configData?.direccion || tiendaData?.Direccion || "",
        telefono: configData?.telefono || "",
        ticketTitle: isCierre ? "REPORTE DE CIERRE (Z)" : "REPORTE DE CAJA (X)",
        fecha: new Date().toLocaleString(),
        cajero: usuarioAbre || "Sistema",
        reporteText: reporteText
    };

    setPrintData(ticketProps);

    setTimeout(async () => {
      const currentSettings = getPrintSettings();
      setPrintSettings(currentSettings);
      if (currentSettings.mode === 'QZTRAY' && currentSettings.receiptPrinter) {
        await printHTMLSilent(currentSettings.receiptPrinter, 'print-reporte-caja');
      } else if (currentSettings.mode === 'PDF') {
        await generatePDF('print-reporte-caja', `Reporte_Caja_${idCaja}.pdf`);
      } else {
        await printHTMLBrowserClean('print-reporte-caja');
      }
    }, 350);
  };

  useEffect(() => {
    if (useCalculadora) {
      const total = 
        (Number(denominaciones.b500) * 500) +
        (Number(denominaciones.b100) * 100) +
        (Number(denominaciones.b50) * 50) +
        (Number(denominaciones.b20) * 20) +
        (Number(denominaciones.b10) * 10) +
        (Number(denominaciones.b5) * 5) +
        (Number(denominaciones.b2) * 2) +
        (Number(denominaciones.b1) * 1) +
        Number(denominaciones.monedas || 0);
      setMontoReal(total > 0 ? total.toFixed(2) : "");
    }
  }, [denominaciones, useCalculadora]);

  // Cierre Forzado Admin
  const [showForzarModal, setShowForzarModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [passForzarCierre, setPassForzarCierre] = useState("");
  
  const loadData = async () => {
    if (!activeStoreId) return;
    setLoading(true);

    if (!currentUser) {
      const userRes = await getSessionUsuario();
      if (userRes.success && userRes.user) {
        setCurrentUser(userRes.user);
      }
    }

    const res = await getCajaActiva(activeStoreId);
    if (res.success) {
      setCaja(res.data);
      if (res.data) {
        const movRes = await getMovimientos(res.data.id_caja);
        if (movRes.success && movRes.data) setMovimientos(movRes.data);
        const alertRes = await getAlertasCaja(activeStoreId);
        if (alertRes.success && alertRes.alertas) setAlertas(alertRes.alertas);
      }
    }
    setLoading(false);
  };

  const loadHistorial = async () => {
    if (!activeStoreId) return;
    const res = await obtenerHistorialCajas(activeStoreId);
    if (res.success && res.data) {
      setHistorialCajas(res.data);
    }
  };

  const handleVerReporteVisual = async (idCaja: number) => {
    const res = await generarReporteCaja(idCaja);
    if (res.success && res.reporteText) {
      setReporteVisual(res.reporteText);
    } else {
      alert(res.error || "Error al obtener reporte");
    }
  };

  useEffect(() => {
    loadData();
  }, [activeStoreId]);

  const handleAbrirCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingAbrir) return;
    if (!activeStoreId) return;
    if (isNaN(Number(montoInicial)) || Number(montoInicial) < 0) {
      alert("Ingrese un monto inicial válido.");
      return;
    }
    if (!passAbrir) { alert("Debe ingresar su contraseña."); return; }
    
    setIsSubmittingAbrir(true);
    try {
      const res = await abrirCaja(activeStoreId, passAbrir, Number(montoInicial));
      if (res.success) {
        setMontoInicial("");
        setPassAbrir("");
        await loadData();
      } else {
        alert(res.error);
      }
    } finally {
      setIsSubmittingAbrir(false);
    }
  };

  const handleAgregarMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingMov) return;
    if (!caja) return;
    if (isNaN(Number(movMonto)) || Number(movMonto) <= 0) {
      alert("Ingrese un monto válido mayor a 0.");
      return;
    }
    if (!passMov) { alert("Debe ingresar su contraseña."); return; }

    setIsSubmittingMov(true);
    try {
      const conceptoFinal = `[${movCategoria}] ${movConcepto}`;
      const res = await agregarMovimiento(caja.id_caja, passMov, movTipo, conceptoFinal, Number(movMonto));
      if (res.success) {
        setShowMovModal(false);
        setMovConcepto("");
        setMovCategoria("Varios");
        setMovMonto("");
        setPassMov("");
        await loadData();
      } else {
        alert(res.error);
      }
    } finally {
      setIsSubmittingMov(false);
    }
  };

  const handleCerrarCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingCerrar) return;
    if (!caja) return;
    if (isNaN(Number(montoReal)) || Number(montoReal) < 0) {
      alert("Ingrese el efectivo físico total válido.");
      return;
    }
    if (!passCerrar) { alert("Debe ingresar su contraseña."); return; }

    setIsSubmittingCerrar(true);
    try {
      const res = await cerrarCaja(
        caja.id_caja, 
        passCerrar, 
        Number(montoReal),
        Number(fondoFlotante) || 0,
        useCalculadora ? JSON.stringify(denominaciones) : undefined
      );
      if (res.success && res.data) {
        setShowCierreModal(false);
        
        // El correo automático ya se envió desde el backend. 
        setSuccessMessage("¡Cierre exitoso! El reporte de ganancias ha sido enviado automáticamente a los correos configurados.");
        
        // Imprimir automáticamente el reporte Z
        await handleImprimirReporte(caja.id_caja, true);
        
        setCaja(null);
        setMontoReal("");
        setPassCerrar("");
        await loadData();
      } else {
        alert(res.error);
      }
    } finally {
      setIsSubmittingCerrar(false);
    }
  };

  const handleForzarCierre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingForzar) return;
    if (!passForzarCierre) { alert("Debe ingresar la contraseña de Administrador."); return; }
    
    if (confirm("¿Está seguro de que desea FORZAR el cierre de esta caja expirada? El sistema la cuadrará automáticamente al teórico.")) {
      setIsSubmittingForzar(true);
      try {
        const res = await forzarCierreCaja(caja.id_caja, passForzarCierre);
        if (res.success) {
          setSuccessMessage("Caja cerrada forzosamente con éxito. El reporte fue enviado por correo a los administradores.");
          setShowForzarModal(false);
          setPassForzarCierre("");
          setCaja(null);
          await loadData();
        } else {
          alert(res.error);
        }
      } finally {
        setIsSubmittingForzar(false);
      }
    }
  };

  const handleVerificarPasswordCuadre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordCuadre.trim()) {
      setPasswordError("Por favor ingrese su contraseña o PIN.");
      return;
    }
    setIsVerifyingPassword(true);
    setPasswordError("");
    try {
      const res = await verificarPasswordCuadre(passwordCuadre);
      if (res.success) {
        setIsExpectedCashVisible(true);
        setUsuarioRevelador(res.usuario || "Usuario");
        setShowPasswordModal(false);
        setPasswordCuadre("");
      } else {
        setPasswordError(res.error || "Contraseña o PIN incorrecto.");
        setPasswordCuadre("");
      }
    } catch (err: any) {
      setPasswordError(err.message || "Error al verificar credenciales.");
    } finally {
      setIsVerifyingPassword(false);
    }
  };

  const renderPasswordModal = () => {
    if (!showPasswordModal) return null;
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
        <div className="glass-panel max-w-sm w-full p-6 rounded-3xl shadow-2xl border border-amber-300 dark:border-amber-500/30 text-center relative overflow-hidden animate-in zoom-in-95 bg-white dark:bg-slate-900">
          <button 
            type="button"
            onClick={() => { setShowPasswordModal(false); setPasswordError(""); setPasswordCuadre(""); }}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1"
          >
            <X size={20} />
          </button>

          <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center mx-auto mb-4 text-amber-600 dark:text-amber-400">
            <Lock size={26} className="animate-pulse" />
          </div>

          <h2 className="text-xl font-black text-slate-900 dark:text-white mb-1">Autorización de Seguridad</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
            Ingrese su contraseña o PIN de Administrador para desbloquear la visualización del cuadre teórico de caja.
          </p>

          {passwordError && (
            <div className="mb-4 p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2 text-left">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleVerificarPasswordCuadre} className="space-y-4">
            <div className="relative">
              <input
                type={showPasswordText ? "text" : "password"}
                value={passwordCuadre}
                onChange={(e) => setPasswordCuadre(e.target.value)}
                placeholder="Contraseña o PIN"
                autoFocus
                disabled={isVerifyingPassword}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-amber-500 rounded-xl py-3 pl-4 pr-11 text-center font-bold tracking-wider text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPasswordText(!showPasswordText)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 transition-colors"
                tabIndex={-1}
              >
                {showPasswordText ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setShowPasswordModal(false); setPasswordError(""); setPasswordCuadre(""); }}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isVerifyingPassword || !passwordCuadre.trim()}
                className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white dark:text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md hover:shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
              >
                {isVerifyingPassword ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Verificando...
                  </>
                ) : (
                  <>
                    <Unlock size={16} />
                    Desbloquear
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  if (!activeStoreId) {
    return (
      <div className="glass-panel p-10 rounded-2xl text-center text-foreground-muted">
        <Activity size={48} className="mx-auto mb-4 opacity-50" />
        <h2 className="text-xl font-bold">Seleccione una tienda</h2>
        <p>Debe seleccionar una tienda para gestionar la caja.</p>
      </div>
    );
  }

  // OVERLAY MENSAJE DE ÉXITO PREMIUM
  const SuccessOverlay = () => {
    if (!successMessage) return null;
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <div className="glass-panel p-10 rounded-3xl w-full max-w-md text-center border-emerald-500/30 shadow-[0_0_50px_rgba(16,185,129,0.15)] bg-white/90 dark:bg-slate-900/90 relative overflow-hidden animate-in fade-in zoom-in duration-300">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
          
          <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-emerald-500/20">
            <svg className="w-10 h-10 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          
          <h2 className="text-2xl font-black text-foreground mb-4">Operación Completada</h2>
          <p className="text-foreground-muted mb-8 text-sm leading-relaxed">
            {successMessage}
          </p>
          
          <button 
            onClick={() => setSuccessMessage(null)}
            className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold uppercase tracking-wider transition-colors shadow-lg"
          >
            Continuar
          </button>
        </div>
      </div>
    );
  };

  if (loading) {
    return <div className="text-center p-10">Cargando datos de caja...</div>;
  }

  // Si no hay caja abierta
  if (!caja) {
    return (
      <>
        <SuccessOverlay />
        <div className="flex justify-center items-center h-[calc(100vh-200px)] animate-in fade-in zoom-in duration-500">
        <div className="glass-panel p-8 rounded-3xl w-full max-w-md relative overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 shadow-2xl">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
          
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-500/10 rounded-full flex items-center justify-center border border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <Lock size={32} />
            </div>
          </div>
          
          <h2 className="text-2xl font-black text-center mb-2 text-slate-900 dark:text-white">Caja Cerrada</h2>
          <p className="text-center text-slate-600 dark:text-slate-400 text-sm mb-8">
            Debe aperturar la caja para registrar ventas en la tienda seleccionada.
          </p>

          <form onSubmit={handleAbrirCaja} className="space-y-6">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                Fondo Inicial (L.)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 font-bold">L.</span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={montoInicial}
                  onChange={(e) => setMontoInicial(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl py-4 pl-12 pr-4 text-xl font-bold focus:outline-none focus:border-emerald-500 transition-colors text-slate-900 dark:text-white mb-4 shadow-inner"
                  placeholder="0.00"
                />
              </div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 mt-4">
                Firma Digital (Contraseña)
              </label>
              <input
                type="password"
                required
                value={passAbrir}
                onChange={(e) => setPassAbrir(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl py-3 px-4 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 transition-colors mb-2"
                placeholder="Ingresa tu contraseña"
              />
            </div>
            
            <button
              type="submit"
              disabled={isSubmittingAbrir}
              className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold text-lg uppercase tracking-wider transition-all shadow-md hover:shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
            >
              {isSubmittingAbrir ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Abriendo Turno...
                </>
              ) : (
                <>
                  <Unlock size={20} />
                  Abrir Turno de Caja
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => { setShowHistorialModal(true); loadHistorial(); }}
              className="w-full py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-colors flex items-center justify-center gap-2"
            >
              <History size={18} />
              Historial de Cajas Pasadas
            </button>
          </form>
        </div>
      </div>
      </>
    );
  }

  // SI LA CAJA ESTÁ ABIERTA
  const totalIngresos = movimientos
    .filter(m => m.tipo === "INGRESO" && 
      !m.concepto.startsWith("Venta POS") &&
      !m.concepto.endsWith(" - Transferencia") &&
      !m.concepto.endsWith(" - Tarjeta") &&
      !m.concepto.endsWith(" - Crédito") &&
      !m.concepto.endsWith(" - Credito")
    )
    .reduce((sum, m) => sum + Number(m.monto), 0);
  const totalEgresos = movimientos
    .filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci"))
    .reduce((sum, m) => sum + Number(m.monto), 0);
  const teorico = caja.monto_inicial + caja.ventas_efectivo + totalIngresos - totalEgresos;

  // REGLA DE SEGURIDAD ESTRICTA:
  // Los montos totales inician SIEMPRE OCULTOS cada vez que se abre el panel.
  // Para visualizarlos es obligatorio colocar la contraseña o PIN de Administrador / usuario autorizado.
  const canViewTotals = isExpectedCashVisible;

  if (caja.isExpirada) {
    return (
      <div className="animate-in fade-in zoom-in duration-500 flex flex-col items-center justify-center mt-10">
        <div className="glass-panel p-8 rounded-3xl w-full max-w-2xl border border-red-200 dark:border-red-500/30 bg-red-50/80 dark:bg-red-950/20 shadow-2xl shadow-red-950/10">
          <div className="flex items-center gap-4 mb-6 text-red-600 dark:text-red-500">
            <AlertTriangle size={40} className="animate-pulse" />
            <h2 className="text-2xl font-black uppercase text-slate-900 dark:text-white">Turno de Caja Expirado</h2>
          </div>
          <p className="text-slate-800 dark:text-slate-200 text-lg mb-4">
            La caja actual fue abierta el <strong>{new Date(caja.fecha_apertura).toLocaleDateString()}</strong> por <span className="font-bold text-slate-900 dark:text-white">{caja.UsuarioAbre?.usuario}</span>. 
          </p>
          <div className="bg-red-100/70 dark:bg-red-500/10 p-4 rounded-xl border border-red-200 dark:border-red-500/20 mb-8">
            <p className="text-red-700 dark:text-red-400 font-bold text-sm">
              El sistema requiere que cada día tenga su propio cierre de caja. No podrá registrar ventas, talleres ni abonos hasta que realice el cierre pendiente.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4">
            <button
              onClick={() => setShowCierreModal(true)}
              className="flex-1 py-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold uppercase tracking-wider transition-all shadow-md hover:shadow-lg shadow-red-500/20 flex items-center justify-center gap-2"
            >
              <Lock size={20} />
              Realizar Cierre Pendiente
            </button>
            <button
              onClick={() => setShowForzarModal(true)}
              className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-red-600 border border-red-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-red-400 dark:border-red-500/30 rounded-xl font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2"
            >
              <ShieldAlert size={20} />
              Forzar Cierre (Admin)
            </button>
          </div>
        </div>

        {/* Modal Cierre Forzado Admin */}
        {showForzarModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="glass-panel w-full max-w-md p-8 rounded-2xl relative border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 shadow-2xl">
              <h3 className="text-xl font-bold text-red-600 dark:text-red-400 mb-2 flex items-center gap-2">
                <ShieldAlert size={24} />
                Cierre Forzado
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">Esta acción asume que el efectivo está completo y ajusta el reporte al monto teórico esperado. Solo para administradores.</p>
              
              <form onSubmit={handleForzarCierre}>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                  Contraseña de Administrador
                </label>
                <input
                  type="password"
                  required
                  value={passForzarCierre}
                  onChange={(e) => setPassForzarCierre(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl py-3 px-4 text-slate-900 dark:text-white focus:outline-none focus:border-red-500 transition-colors mb-6"
                  placeholder="Tu contraseña"
                />
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => setShowForzarModal(false)} className="px-6 py-3 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors">
                    Cancelar
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSubmittingForzar}
                    className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-all shadow-md flex items-center gap-2"
                  >
                    {isSubmittingForzar ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Procesando...
                      </>
                    ) : (
                      "Confirmar Cierre"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal de Cierre Normal incrustado para la vista bloqueada */}
        {showCierreModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="glass-panel w-full max-w-md rounded-2xl relative border border-red-300 dark:border-red-500/40 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
              {/* Header Fijo */}
              <div className="p-6 pb-3 flex-shrink-0 text-center border-b border-slate-100 dark:border-slate-800/80">
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">Cerrar Caja Pendiente</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">Ingrese el efectivo real contado (billetes y monedas) de ese día.</p>
              </div>
              
              {/* Cuerpo Scrolleable */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-xl p-4 relative text-left">
                  <p className="text-sm text-emerald-800 dark:text-emerald-400 font-bold mb-1">Cierre Ciego de Caja</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 mb-2">Por motivos de seguridad, el total teórico está oculto. Por favor, cuente el dinero en su gaveta e ingrese el total exacto.</p>
                  {canViewTotals ? (
                    <>
                      <p className="text-lg text-emerald-800 dark:text-emerald-400 font-bold mt-2">
                        Total Esperado: L. {teorico.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/70 mt-1">
                        (Inicio: {caja.monto_inicial.toFixed(2)} + Ventas Efectivo: {caja.ventas_efectivo.toFixed(2)} + Ingresos: {totalIngresos.toFixed(2)} - Egresos: {totalEgresos.toFixed(2)})
                      </p>
                    </>
                  ) : (
                    <button 
                      type="button" 
                      onClick={() => { setShowPasswordModal(true); setPasswordError(""); setPasswordCuadre(""); }} 
                      className="absolute top-4 right-4 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white dark:bg-amber-500/20 dark:hover:bg-amber-500/30 dark:text-amber-300 dark:border dark:border-amber-500/30 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Eye size={12} />
                      Ver (Contraseña)
                    </button>
                  )}
                </div>

                <div className="bg-slate-50 dark:bg-black/40 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between items-center mb-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-slate-800 dark:text-slate-200 font-bold text-sm">Usar Calculadora de Billetes</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" checked={useCalculadora} onChange={() => setUseCalculadora(!useCalculadora)} />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-red-500"></div>
                    </label>
                  </div>

                  {useCalculadora && (
                    <div className="grid grid-cols-2 gap-3 mb-4 max-h-[35vh] overflow-y-auto pr-2">
                      {[500, 100, 50, 20, 10, 5, 2, 1].map((denom) => (
                        <div key={denom} className="flex items-center gap-2">
                          <span className="w-10 text-xs font-bold text-slate-600 dark:text-slate-400">L.{denom}</span>
                          <input 
                            type="number" min="0" placeholder="0" 
                            value={denominaciones[`b${denom}` as keyof typeof denominaciones]} 
                            onChange={(e) => setDenominaciones({...denominaciones, [`b${denom}`]: e.target.value})}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-2 focus:border-red-500 text-slate-900 dark:text-white text-sm focus:outline-none"
                          />
                        </div>
                      ))}
                      <div className="flex items-center gap-2 col-span-2 mt-2">
                        <span className="w-20 text-xs font-bold text-slate-600 dark:text-slate-400">Monedas L.</span>
                        <input 
                          type="number" step="0.01" min="0" placeholder="0.00" 
                          value={denominaciones.monedas} 
                          onChange={(e) => setDenominaciones({...denominaciones, monedas: e.target.value})}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-2 focus:border-red-500 text-slate-900 dark:text-white text-sm focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between items-center mb-4 mt-2">
                    <span className="text-slate-700 dark:text-slate-300 font-bold text-sm">Efectivo Real (Físico):</span>
                    <div className="relative w-40">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-red-600 dark:text-red-400 font-bold">L.</span>
                      <input
                        type="number"
                        step="0.01"
                        required
                        readOnly={useCalculadora}
                        value={montoReal}
                        onChange={(e) => setMontoReal(e.target.value)}
                        className={`w-full bg-white dark:bg-slate-900 border-2 border-red-500 rounded-lg py-2 pl-8 pr-2 font-black text-slate-900 dark:text-white focus:outline-none focus:border-red-500 focus:ring-4 focus:ring-red-500/20 ${useCalculadora ? 'opacity-70 cursor-not-allowed' : ''}`}
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center mb-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-col">
                      <span className="text-slate-700 dark:text-slate-300 font-bold text-sm">Fondo Flotante:</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">Opcional: Cambio para mañana</span>
                    </div>
                    <div className="relative w-40">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400 font-bold">L.</span>
                      <input
                        type="number"
                        step="0.01"
                        value={fondoFlotante}
                        onChange={(e) => setFondoFlotante(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg py-2 pl-8 pr-2 font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">
                      Firma (Contraseña)
                    </label>
                    <input
                      type="password"
                      required
                      value={passCerrar}
                      onChange={(e) => setPassCerrar(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 transition-colors"
                      placeholder="Tu contraseña"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Fijo (Sticky) */}
              <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex-shrink-0">
                <form onSubmit={handleCerrarCaja} className="flex justify-end gap-3">
                  <button type="button" onClick={() => setShowCierreModal(false)} className="px-5 py-3 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer text-sm">
                    Cancelar
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSubmittingCerrar}
                    className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer text-sm"
                  >
                    {isSubmittingCerrar ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Cerrando Caja...
                      </>
                    ) : (
                      <>
                        <Lock size={18} />
                        Cerrar Caja
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
        {renderPasswordModal()}
      </div>
    );
  }

  return (
    <div className="animate-in fade-in zoom-in duration-500 space-y-6">
      
      {/* Header Info */}
      <div className="glass-panel p-6 rounded-2xl border border-emerald-200 dark:border-emerald-500/20 flex flex-wrap justify-between items-center gap-4 bg-emerald-50/70 dark:bg-emerald-950/20 shadow-xs">
        <div>
          <h2 className="text-xl font-black text-emerald-800 dark:text-emerald-400 flex items-center gap-2">
            <Unlock size={20} />
            Caja Activa #{caja.id_caja}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Abierta por <span className="font-bold text-slate-900 dark:text-white">{caja.UsuarioAbre?.usuario}</span> el {new Date(caja.fecha_apertura).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { setShowHistorialModal(true); loadHistorial(); }}
            className="px-5 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-all flex items-center gap-2 shadow-xs hover:shadow"
          >
            <History size={18} />
            Historial Cajas
          </button>
          <button
            onClick={() => handleImprimirReporte(caja.id_caja, false)}
            className="px-5 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-all flex items-center gap-2 shadow-xs hover:shadow"
          >
            <FileText size={18} />
            Imprimir Reporte X
          </button>
          <button
            onClick={() => setShowCierreModal(true)}
            className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-all shadow-md hover:shadow-lg shadow-red-500/20 flex items-center gap-2"
          >
            <Lock size={18} />
            Cerrar Caja (Z)
          </button>
        </div>
      </div>

      {/* Tarjetas de Resumen y Métricas Clave */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Monto de Apertura */}
        <div className="glass-panel p-5 rounded-2xl border border-blue-200/90 dark:border-blue-500/20 bg-gradient-to-br from-blue-50/70 to-white dark:from-blue-950/20 dark:to-transparent shadow-xs">
          <div className="flex justify-between items-start mb-3">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Monto de Apertura</h3>
            <div className="p-2.5 bg-blue-100 dark:bg-blue-500/10 rounded-xl text-blue-700 dark:text-blue-400">
              <Wallet size={18} />
            </div>
          </div>
          <p className="text-2xl lg:text-3xl font-black text-blue-700 dark:text-blue-400 font-mono tracking-tight">
            L. {caja.monto_inicial.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">Efectivo base al iniciar turno</p>
        </div>

        {/* Ventas en Efectivo */}
        <div className="glass-panel p-5 rounded-2xl border border-emerald-200/90 dark:border-emerald-500/20 bg-gradient-to-br from-emerald-50/70 to-white dark:from-emerald-950/20 dark:to-transparent shadow-xs">
          <div className="flex justify-between items-start mb-3">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ventas Efectivo</h3>
            <div className="p-2.5 bg-emerald-100 dark:bg-emerald-500/10 rounded-xl text-emerald-700 dark:text-emerald-400">
              <ArrowUpRight size={18} />
            </div>
          </div>
          <p className="text-2xl lg:text-3xl font-black text-emerald-700 dark:text-emerald-400 font-mono tracking-tight">
            L. {caja.ventas_efectivo.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">{caja.cantidad_ventas} transacciones asociadas</p>
        </div>

        {/* Movimientos Caja Chica (Neto) */}
        <div className="glass-panel p-5 rounded-2xl border border-teal-200/90 dark:border-teal-500/20 bg-gradient-to-br from-teal-50/70 to-white dark:from-teal-950/20 dark:to-transparent shadow-xs">
          <div className="flex justify-between items-start mb-3">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Caja Chica (Neto)</h3>
            <div className="p-2.5 bg-teal-100 dark:bg-teal-500/10 rounded-xl text-teal-700 dark:text-teal-400">
              <Activity size={18} />
            </div>
          </div>
          <p className={`text-2xl lg:text-3xl font-black font-mono tracking-tight ${(totalIngresos - totalEgresos) >= 0 ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-500'}`}>
            {(totalIngresos - totalEgresos) >= 0 ? '+' : '-'} L. {Math.abs(totalIngresos - totalEgresos).toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">
            +L. {totalIngresos.toFixed(2)} ing. | -L. {totalEgresos.toFixed(2)} egr.
          </p>
        </div>

        {/* Total Efectivo en Caja (Teórico) con Protección de Visibilidad */}
        {canViewTotals ? (
          <div className="glass-panel p-5 rounded-2xl border border-emerald-300 dark:border-emerald-500/30 bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-950/20 dark:to-transparent shadow-xs transition-all animate-in fade-in">
            <div className="flex justify-between items-start mb-3">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-emerald-900 dark:text-emerald-400 uppercase tracking-wider">Total en Caja (Teórico)</h3>
                {usuarioRevelador && (
                  <span className="text-[10px] bg-emerald-200 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 px-2 py-0.5 rounded-md font-mono font-bold">
                    {usuarioRevelador}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsExpectedCashVisible(false)}
                  title="Ocultar nuevamente (Bloquear para privacidad)"
                  className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 dark:text-emerald-300 dark:border-emerald-500/30 text-[11px] font-bold flex items-center gap-1 transition-colors"
                >
                  <EyeOff size={13} />
                  Ocultar
                </button>
                <div className="p-2 bg-emerald-200/60 dark:bg-emerald-500/20 rounded-xl text-emerald-800 dark:text-emerald-300">
                  <DollarSign size={18} />
                </div>
              </div>
            </div>
            <p className="text-2xl lg:text-3xl font-black text-emerald-700 dark:text-emerald-300 font-mono tracking-tight">
              L. {teorico.toFixed(2)}
            </p>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-400/80 mt-2 font-medium">Efectivo total esperado en gaveta</p>
          </div>
        ) : (
          <div className="glass-panel p-5 rounded-2xl border border-amber-300 dark:border-amber-500/30 bg-gradient-to-br from-amber-50/90 via-amber-50/40 to-white dark:from-amber-950/20 dark:via-amber-900/10 dark:to-transparent shadow-xs relative overflow-hidden transition-all group animate-in fade-in">
            <div className="flex justify-between items-start mb-3">
              <h3 className="text-xs font-bold text-amber-900 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Lock size={13} className="text-amber-600 dark:text-amber-400" />
                Total en Caja (Teórico)
              </h3>
              <button
                type="button"
                onClick={() => { setShowPasswordModal(true); setPasswordError(""); setPasswordCuadre(""); }}
                title="Haga clic para colocar contraseña y desbloquear"
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shadow-xs hover:shadow transition-all flex items-center gap-1.5 active:scale-95"
              >
                <Eye size={13} />
                Revelar
              </button>
            </div>

            <div className="my-1.5 flex items-center">
              <div 
                onClick={() => { setShowPasswordModal(true); setPasswordError(""); setPasswordCuadre(""); }}
                className="cursor-pointer relative overflow-hidden px-4 py-2.5 rounded-xl bg-amber-100/90 dark:bg-slate-900 border border-amber-300 dark:border-amber-500/40 shadow-inner flex items-center gap-3 transition-all hover:border-amber-400 hover:bg-amber-100 dark:hover:bg-slate-800"
                title="Haga clic para colocar contraseña y desbloquear"
              >
                <span className="font-mono text-amber-900 dark:text-amber-400 font-black text-sm">L.</span>
                <div className="flex items-center gap-1.5 py-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)] animate-pulse"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/90 dark:bg-amber-400/90 shadow-[0_0_8px_rgba(245,158,11,0.6)] animate-pulse [animation-delay:150ms]"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 dark:bg-amber-400/80 shadow-[0_0_8px_rgba(245,158,11,0.4)] animate-pulse [animation-delay:300ms]"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/70 dark:bg-amber-400/70 shadow-[0_0_8px_rgba(245,158,11,0.3)] animate-pulse [animation-delay:450ms]"></span>
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-amber-500 text-white shadow-xs ml-1">
                  Ciego
                </span>
              </div>
            </div>

            <p className="text-xs text-amber-800 dark:text-amber-400/80 mt-2 font-medium flex items-center gap-1">
              <span>🔒 Requiere contraseña de usuario</span>
            </p>
          </div>
        )}
      </div>

      {/* Banner de Desglose Matemático del Cuadre */}
      <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/50 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs md:text-sm">
          <div className="flex items-center gap-2 font-black text-slate-800 dark:text-slate-200">
            <Activity size={16} className="text-blue-600 dark:text-blue-400" />
            <span className="uppercase tracking-wider text-[11px]">Fórmula de Cuadre:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <span className="bg-blue-50 text-blue-900 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30 px-2.5 py-1 rounded-lg font-semibold shadow-xs">
              Apertura: <strong>L. {caja.monto_inicial.toFixed(2)}</strong>
            </span>
            <span className="text-slate-400 dark:text-slate-500 font-black text-sm">+</span>
            <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 px-2.5 py-1 rounded-lg font-semibold shadow-xs">
              Ventas Efe: <strong>L. {caja.ventas_efectivo.toFixed(2)}</strong>
            </span>
            <span className="text-slate-400 dark:text-slate-500 font-black text-sm">+</span>
            <span className="bg-teal-50 text-teal-900 border border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30 px-2.5 py-1 rounded-lg font-semibold shadow-xs">
              Ingresos: <strong>L. {totalIngresos.toFixed(2)}</strong>
            </span>
            <span className="text-slate-400 dark:text-slate-500 font-black text-sm">-</span>
            <span className="bg-rose-50 text-rose-900 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30 px-2.5 py-1 rounded-lg font-semibold shadow-xs">
              Egresos: <strong>L. {totalEgresos.toFixed(2)}</strong>
            </span>
            <span className="text-slate-400 dark:text-slate-500 font-black text-sm">=</span>
            {canViewTotals ? (
              <div className="inline-flex items-center gap-1.5">
                <span className="bg-emerald-100 text-emerald-950 border border-emerald-300 dark:bg-emerald-500/25 dark:text-emerald-200 dark:border-emerald-500/40 px-3 py-1 rounded-lg font-black shadow-xs inline-flex items-center gap-1.5">
                  <span>Total Esperado: </span>
                  <strong>L. {teorico.toFixed(2)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setIsExpectedCashVisible(false)}
                  title="Ocultar monto"
                  className="p-1 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-800 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 dark:text-emerald-300 transition-colors"
                >
                  <EyeOff size={13} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setShowPasswordModal(true); setPasswordError(""); setPasswordCuadre(""); }}
                title="Haga clic para colocar contraseña y revelar"
                className="cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 shadow-xs dark:bg-amber-500/10 dark:hover:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30 px-3 py-1 rounded-lg font-bold inline-flex items-center gap-2 transition-all group"
              >
                <Lock size={12} className="text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform" />
                <span>Total Esperado:</span>
                <span className="inline-flex items-center gap-1 font-mono text-amber-800 dark:text-amber-400 font-bold">
                  <span>L.</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse [animation-delay:150ms]"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse [animation-delay:300ms]"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse [animation-delay:450ms]"></span>
                </span>
                <Eye size={12} className="text-amber-600 dark:text-amber-400 opacity-80 group-hover:opacity-100 transition-opacity ml-0.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Panel de Alertas Rápidas */}
      {alertas && (alertas.ordenesSinCobrar > 0 || alertas.prestamosPendientes > 0) && (
        <div className="bg-amber-50 dark:bg-orange-500/10 border-l-4 border-amber-500 p-4 rounded-r-xl border border-amber-200 dark:border-transparent shadow-xs">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={18} className="text-amber-600 dark:text-orange-500" />
            <h3 className="font-bold text-amber-900 dark:text-orange-400">Atención: Tareas pendientes para hoy</h3>
          </div>
          <ul className="list-disc list-inside text-sm text-slate-700 dark:text-slate-300 space-y-1 ml-6">
            {alertas.ordenesSinCobrar > 0 && (
              <li>Tienes <strong>{alertas.ordenesSinCobrar}</strong> órdenes de taller entregadas hoy sin venta asociada.</li>
            )}
            {alertas.prestamosPendientes > 0 && (
              <li>Hay <strong>{alertas.prestamosPendientes}</strong> préstamos/ventas al crédito registrados hoy con saldo pendiente.</li>
            )}
          </ul>
        </div>
      )}

      {/* Sección de Movimientos Manuales (Caja Chica) */}
      <div className="glass-panel rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs bg-white dark:bg-slate-900/40">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50/80 dark:bg-slate-900/60">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity size={20} className="text-blue-600 dark:text-blue-400" />
            Movimientos de Caja Chica
          </h3>
          <button
            onClick={() => setShowMovModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-sm flex items-center gap-2 text-sm font-bold active:scale-95"
          >
            <Plus size={16} />
            Nuevo Movimiento
          </button>
        </div>
        
        <div className="p-0 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-100/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-6 py-3.5 font-bold">Hora</th>
                <th className="px-6 py-3.5 font-bold">Tipo</th>
                <th className="px-6 py-3.5 font-bold">Concepto</th>
                <th className="px-6 py-3.5 font-bold">Usuario</th>
                <th className="px-6 py-3.5 font-bold text-right">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {movimientos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500 dark:text-slate-400">
                    No se han registrado retiros ni ingresos adicionales hoy.
                  </td>
                </tr>
              ) : (
                movimientos.map((m) => (
                  <tr key={m.id_movimiento} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400">{new Date(m.fecha).toLocaleTimeString()}</td>
                    <td className="px-6 py-3.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold ${
                        m.tipo === 'INGRESO' 
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30' 
                          : 'bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
                      }`}>
                        {m.tipo === 'INGRESO' ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>}
                        {m.tipo}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-slate-800 dark:text-slate-100">{m.concepto}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-600 dark:text-slate-400 font-medium">{m.Usuario?.usuario}</td>
                    <td className={`px-6 py-3.5 font-black text-right ${m.tipo === 'INGRESO' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {m.tipo === 'INGRESO' ? '+' : '-'} L. {Number(m.monto).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nuevo Movimiento */}
      {showMovModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel p-6 rounded-2xl w-full max-w-md relative border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <h2 className="text-xl font-bold mb-6 text-slate-900 dark:text-white">Agregar Movimiento Manual</h2>
            
            <form onSubmit={handleAgregarMovimiento} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Tipo de Movimiento</label>
                <div className="flex gap-2">
                  <button 
                    type="button" 
                    onClick={()=>setMovTipo("EGRESO")} 
                    className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all border ${movTipo === "EGRESO" ? "bg-rose-50 border-2 border-rose-500 text-rose-700 dark:bg-rose-500/20 dark:border-rose-500 dark:text-rose-400" : "bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700"}`}
                  >
                    Retiro / Gasto
                  </button>
                  <button 
                    type="button" 
                    onClick={()=>setMovTipo("INGRESO")} 
                    className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all border ${movTipo === "INGRESO" ? "bg-emerald-50 border-2 border-emerald-500 text-emerald-700 dark:bg-emerald-500/20 dark:border-emerald-500 dark:text-emerald-400" : "bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700"}`}
                  >
                    Ingreso Extra
                  </button>
                </div>
              </div>

              {movTipo === "EGRESO" && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Categoría</label>
                  <select 
                    value={movCategoria} 
                    onChange={e=>setMovCategoria(e.target.value)} 
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:border-blue-500 text-slate-900 dark:text-white"
                  >
                    <option value="Varios">Varios</option>
                    <option value="Proveedores">Pago a Proveedores</option>
                    <option value="Insumos">Insumos / Limpieza</option>
                    <option value="Alimentación">Alimentación</option>
                    <option value="Servicios">Pago de Servicios</option>
                    <option value="Planilla">Adelanto / Planilla</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Concepto / Motivo</label>
                <input 
                  type="text" 
                  required 
                  value={movConcepto} 
                  onChange={e=>setMovConcepto(e.target.value.toUpperCase())} 
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:border-blue-500 text-slate-900 dark:text-white uppercase placeholder:text-slate-400 dark:placeholder:text-slate-600" 
                  placeholder="Ej. COMPRA DE AGUA" 
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Monto (L.)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  required 
                  value={movMonto} 
                  onChange={e=>setMovMonto(e.target.value)} 
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:border-blue-500 text-slate-900 dark:text-white font-bold" 
                  placeholder="0.00" 
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Firma Digital (Contraseña)</label>
                <input 
                  type="password" 
                  required 
                  value={passMov} 
                  onChange={e=>setPassMov(e.target.value)} 
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:border-blue-500 text-slate-900 dark:text-white" 
                  placeholder="Confirma tu identidad" 
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button 
                  type="button" 
                  onClick={()=>setShowMovModal(false)} 
                  className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300 rounded-xl transition-colors font-bold text-sm"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  disabled={isSubmittingMov}
                  className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-all shadow-md flex items-center justify-center gap-2 text-sm"
                >
                  {isSubmittingMov ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    "Guardar"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Cuadre y Cierre */}
      {showCierreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="glass-panel bg-white dark:bg-slate-900 border border-red-300 dark:border-red-500/40 rounded-3xl w-full max-w-lg shadow-2xl relative flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header Fijo */}
            <div className="p-6 pb-3 flex-shrink-0 text-center border-b border-slate-100 dark:border-slate-800/80">
              <div className="flex justify-center mb-3">
                <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 rounded-full flex items-center justify-center border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400">
                  <Lock size={24} />
                </div>
              </div>
              
              <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-1">Cierre de Caja</h2>
              <p className="text-red-600 dark:text-red-400 font-medium text-xs">
                Por favor cuente el dinero físico en su gaveta e ingrese el total. Esta acción cerrará el turno y generará el reporte de WhatsApp.
              </p>
            </div>

            {/* Cuerpo Scrolleable */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-xl p-4 relative text-left">
                <p className="text-sm text-emerald-800 dark:text-emerald-400 font-bold mb-1">Cierre Ciego de Caja</p>
                <p className="text-sm text-slate-700 dark:text-slate-300 mb-2">Por motivos de seguridad, el total teórico está oculto.</p>
                
                {canViewTotals ? (
                  <p className="text-lg text-emerald-800 dark:text-emerald-400 font-bold mt-2">
                    Total Esperado: L. {teorico.toFixed(2)}
                  </p>
                ) : (
                  <button 
                    type="button" 
                    onClick={() => { setShowPasswordModal(true); setPasswordError(""); setPasswordCuadre(""); }} 
                    className="absolute top-4 right-4 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white dark:bg-amber-500/20 dark:hover:bg-amber-500/30 dark:text-amber-300 dark:border dark:border-amber-500/30 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Eye size={12} />
                    Ver (Contraseña)
                  </button>
                )}
              </div>

              <div className="bg-slate-50 dark:bg-black/40 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between items-center mb-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-slate-800 dark:text-slate-200 font-bold text-sm">Usar Calculadora de Billetes</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={useCalculadora} onChange={() => setUseCalculadora(!useCalculadora)} />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-red-500"></div>
                  </label>
                </div>

                {useCalculadora && (
                  <div className="grid grid-cols-2 gap-3 mb-4 max-h-[35vh] overflow-y-auto pr-2">
                    {[500, 100, 50, 20, 10, 5, 2, 1].map((denom) => (
                      <div key={denom} className="flex items-center gap-2">
                        <span className="w-10 text-xs font-bold text-slate-600 dark:text-slate-400">L.{denom}</span>
                        <input 
                          type="number" min="0" placeholder="0" 
                          value={denominaciones[`b${denom}` as keyof typeof denominaciones]} 
                          onChange={(e) => setDenominaciones({...denominaciones, [`b${denom}`]: e.target.value})}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-2 focus:border-red-500 text-slate-900 dark:text-white text-sm focus:outline-none"
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-2 col-span-2 mt-2">
                      <span className="w-20 text-xs font-bold text-slate-600 dark:text-slate-400">Monedas L.</span>
                      <input 
                        type="number" step="0.01" min="0" placeholder="0.00" 
                        value={denominaciones.monedas} 
                        onChange={(e) => setDenominaciones({...denominaciones, monedas: e.target.value})}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-2 focus:border-red-500 text-slate-900 dark:text-white text-sm focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center mb-4 mt-2">
                  <span className="text-slate-700 dark:text-slate-300 font-bold text-sm">Efectivo Real (Físico):</span>
                  <div className="relative w-40">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-red-600 dark:text-red-400 font-bold">L.</span>
                    <input
                      type="number"
                      step="0.01"
                      required
                      readOnly={useCalculadora}
                      value={montoReal}
                      onChange={(e) => setMontoReal(e.target.value)}
                      className={`w-full bg-white dark:bg-slate-900 border-2 border-red-500 rounded-lg py-2 pl-8 pr-2 font-black text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-red-500/20 ${useCalculadora ? 'opacity-70 cursor-not-allowed' : ''}`}
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="flex justify-between items-center mb-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex flex-col">
                    <span className="text-slate-700 dark:text-slate-300 font-bold text-sm">Fondo Flotante:</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Opcional: Cambio para mañana</span>
                  </div>
                  <div className="relative w-40">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400 font-bold">L.</span>
                    <input
                      type="number"
                      step="0.01"
                      value={fondoFlotante}
                      onChange={(e) => setFondoFlotante(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg py-2 pl-8 pr-2 font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Firma Digital (Contraseña)</label>
                  <input 
                    type="password" 
                    required 
                    value={passCerrar} 
                    onChange={e=>setPassCerrar(e.target.value)} 
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-3 focus:outline-none focus:border-red-500 text-slate-900 dark:text-white" 
                    placeholder="Contraseña de autorización" 
                  />
                </div>
              </div>
            </div>

            {/* Footer Fijo / Sticky (Fuera del scroll, siempre anclado abajo) */}
            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex-shrink-0">
              <form onSubmit={handleCerrarCaja} className="flex gap-4">
                <button 
                  type="button" 
                  onClick={()=>setShowCierreModal(false)} 
                  className="w-1/3 py-3.5 px-4 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300 rounded-xl transition-colors font-bold text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  disabled={isSubmittingCerrar}
                  className="w-2/3 py-3.5 px-4 bg-red-600 hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-black uppercase tracking-wider transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 text-sm cursor-pointer"
                >
                  {isSubmittingCerrar ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Procesando Cierre...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={18} />
                      CONFIRMAR CIERRE
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {renderPasswordModal()}

      {/* Hidden Print Root */}
      <div id="print-reporte-caja" className="print-ticket hidden print:block">
        {printData && <TicketReceipt {...printData} />}
      </div>
      {/* Modal: Historial Cajas */}
      {showHistorialModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-2xl p-6 rounded-2xl relative border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-[80vh] shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <History className="text-blue-600 dark:text-blue-400" />
                Historial de Cajas Cerradas
              </h3>
              <button 
                onClick={() => setShowHistorialModal(false)} 
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto pr-2">
              <div className="space-y-3">
                {historialCajas.length === 0 ? (
                  <p className="text-center text-slate-500 dark:text-slate-400 p-10">No hay cajas cerradas en esta tienda.</p>
                ) : (
                  historialCajas.map((hc, idx) => (
                    <div key={idx} className="bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800/40 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/60 p-4 rounded-xl flex justify-between items-center transition-colors shadow-xs">
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Caja #{hc.id_caja}</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Apertura: {new Date(hc.fecha_apertura).toLocaleString()}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Cierre: {hc.fecha_cierre ? new Date(hc.fecha_cierre).toLocaleString() : 'N/A'}</p>
                      </div>
                      <div className="text-right flex flex-col items-end gap-2">
                        <span className={`text-sm font-bold ${Number(hc.diferencia) === 0 ? 'text-emerald-600 dark:text-emerald-400' : (Number(hc.diferencia) > 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400')}`}>
                          Reportado: L. {Number(hc.monto_cierre_real).toFixed(2)}
                        </span>
                        <div className="flex gap-2">
                          <button 
                            onClick={() => handleVerReporteVisual(hc.id_caja)} 
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors shadow-xs"
                          >
                            Ver Detalles
                          </button>
                          <button 
                            onClick={() => handleImprimirReporte(hc.id_caja, true)} 
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
                          >
                            Imprimir
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Ver Reporte Visual */}
      {reporteVisual && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-md p-6 rounded-2xl relative border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Reporte de Caja</h3>
              <button onClick={() => setReporteVisual(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1">
                <X size={20} />
              </button>
            </div>
            <div className="bg-slate-50 dark:bg-black/60 text-slate-900 dark:text-emerald-400 border border-slate-200 dark:border-slate-800 p-4 rounded-xl font-mono text-xs whitespace-pre-wrap max-h-[60vh] overflow-y-auto shadow-inner">
              {reporteVisual}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


