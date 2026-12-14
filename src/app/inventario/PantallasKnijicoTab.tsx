import React, { useState, useMemo, useEffect, useRef } from "react";
import { Plus, Search, Edit2, FileText, Settings, Archive, PackageSearch, Printer, MoreVertical, MapPin, X, XCircle, History, ShoppingCart, Crown, GitMerge, Link2, RefreshCw } from "lucide-react";
import { getPrintSettings, printLabelSilent } from "@/lib/PrintService";
import { SAIRTECH_LOGO_BASE64 } from "@/lib/LogoBase64";
import { createPantallaKnijico, updatePantallaKnijico, updateStockPantalla, crearLoteKnijico, editarLoteKnijico, getKardexKnijicoHistory, registrarMovimientoKardexKnijico, sincronizarStockKnijicoConKardex } from "./actions";
import { searchGlobalKnijicoStock, crearSolicitudTraslado } from "./traslados/actions";
import { useStore } from "@/context/StoreContext";
import VistaConsolidadaKnijico from "./VistaConsolidadaKnijico";
import { getModelosMaestrosSimple } from "./modelos-knijico-actions";
import GestionarPadreKnijicoModal from "./GestionarPadreKnijicoModal";
import ImprimirCajaModal from "./ImprimirCajaModal";

export default function PantallasKnijicoTab({
  storeId,
  pantallas,
  lotes,
  reload,
  logo,
  storeName
}: {
  storeId: number;
  pantallas: any[];
  lotes: any[];
  reload: () => Promise<void>;
  logo?: string | null;
  storeName?: string | null;
}) {
  const { activeStoreId, boundStoreName } = useStore();
  const [modoVista, setModoVista] = useState<'lotes' | 'consolidado'>('lotes');
  const [modelosMaestros, setModelosMaestros] = useState<any[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  useEffect(() => {
    getModelosMaestrosSimple().then(res => {
      if (res.success && res.data) {
        setModelosMaestros(res.data);
      }
    });
    fetch('/api/auth/session')
      .then(res => res.json())
      .then(data => {
        const uid = Number(data?.user?.userId || data?.user?.id_usuario || data?.user?.id || 0);
        if (uid > 0) setCurrentUserId(uid);
      })
      .catch(() => {});
  }, []);

  const [searchTerm, setSearchTerm] = useState("");
  const [searchCaja, setSearchCaja] = useState("");
  const [selectedLote, setSelectedLote] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null);

  const [isGlobalModalOpen, setIsGlobalModalOpen] = useState(false);
  const [globalProduct, setGlobalProduct] = useState<any>(null);
  const [globalStockResults, setGlobalStockResults] = useState<any[]>([]);
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [solicitarQuantities, setSolicitarQuantities] = useState<{[key: number]: number}>({});
  const [solicitarLoading, setSolicitarLoading] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [isSearchAllModalOpen, setIsSearchAllModalOpen] = useState(false);
  const [searchAllQuery, setSearchAllQuery] = useState("");

  const [isGestionarPadreModalOpen, setIsGestionarPadreModalOpen] = useState(false);
  const [selectedPantallaPadre, setSelectedPantallaPadre] = useState<any>(null);
  const [padreModalModo, setPadreModalModo] = useState<"reasignar" | "fusionar">("reasignar");
  const [padreModalIdPadre, setPadreModalIdPadre] = useState<number | null>(null);

  const handleOpenGestionarPadre = (pantalla: any = null, modo: "reasignar" | "fusionar" = "reasignar", idPadre: number | null = null) => {
    setSelectedPantallaPadre(pantalla);
    setPadreModalModo(modo);
    setPadreModalIdPadre(idPadre);
    setIsGestionarPadreModalOpen(true);
  };

  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoteModalOpen, setIsLoteModalOpen] = useState(false);
  const [isImprimirCajaOpen, setIsImprimirCajaOpen] = useState(false);
  const [isLoteEditMode, setIsLoteEditMode] = useState(false);
  const [loteEditId, setLoteEditId] = useState<number | null>(null);
  
  const [loteName, setLoteName] = useState("");
  const [loteStatus, setLoteStatus] = useState("Activo");

  const [pantallaForm, setPantallaForm] = useState({
    id_pantalla: 0,
    id_lote: "",
    modelo_equipo: "",
    numero_caja: "1",
    precio_compra: "",
    precio_cliente: "",
    precio_tecnico: "",
    stock: "0",
    codigo_barras: "",
    estado: "Activa"
  });

  const [isKardexModalOpen, setIsKardexModalOpen] = useState(false);
  const [selectedPantallaKardex, setSelectedPantallaKardex] = useState<any>(null);
  const [kardexHistory, setKardexHistory] = useState<any[]>([]);
  const [isKardexLoading, setIsKardexLoading] = useState(false);
  const [kardexError, setKardexError] = useState<string | null>(null);
  const [kardexForm, setKardexForm] = useState({ tipo: 'Entrada', cantidad: 1, observacion: '', pin: '' });

  const loadKardex = async (pantalla: any) => {
    setIsKardexLoading(true);
    const res = await getKardexKnijicoHistory(pantalla.id_pantalla, storeId);
    if (res.success) {
      setKardexHistory(res.data);
    }
    setIsKardexLoading(false);
  };

  const handleOpenKardex = (pantalla: any) => {
    setSelectedPantallaKardex(pantalla);
    setKardexError(null);
    setKardexForm({ tipo: 'Entrada', cantidad: 1, observacion: '', pin: '' });
    loadKardex(pantalla);
    setIsKardexModalOpen(true);
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setKardexError(null);

    if (!kardexForm.pin.trim()) {
      setKardexError("Se requiere el PIN o contraseña de autorización para firmar el movimiento.");
      return;
    }
    if (!Number.isInteger(Number(kardexForm.cantidad)) || Number(kardexForm.cantidad) <= 0) {
      setKardexError("La cantidad ingresada es inválida. Debe ser un número entero mayor a 0.");
      return;
    }
    if (!kardexForm.observacion.trim()) {
      setKardexError("Debe ingresar una observación o referencia para el movimiento.");
      return;
    }

    setIsKardexLoading(true);
    try {
      const res = await registrarMovimientoKardexKnijico(
        selectedPantallaKardex.id_pantalla,
        storeId,
        kardexForm.tipo as 'Entrada' | 'Salida',
        Number(kardexForm.cantidad),
        kardexForm.observacion,
        kardexForm.pin
      );

      if (res?.success) {
        setKardexError(null);
        setKardexForm({ tipo: 'Entrada', cantidad: 1, observacion: '', pin: '' });
        await loadKardex(selectedPantallaKardex);
        await reload(); // recargar inventario general para ver stock actualizado
        if (res.nuevoStock !== undefined) {
          setSelectedPantallaKardex((prev: any) => prev ? ({ ...prev, stock: res.nuevoStock }) : null);
        }
      } else {
        setKardexError(res?.error || "El servidor devolvió una respuesta de error sin detalle.");
      }
    } catch (error: any) {
      const detail = error?.message ? String(error.message) : String(error);
      setKardexError(`Error inesperado al comunicar con el servidor: ${detail}`);
    } finally {
      setIsKardexLoading(false);
    }
  };

  const [syncingKnijicoId, setSyncingKnijicoId] = useState<number | null>(null);

  const handleSincronizarKnijico = async (idPantalla: number) => {
    if (!storeId) return;
    setSyncingKnijicoId(idPantalla);
    try {
      const res = await sincronizarStockKnijicoConKardex(idPantalla, storeId);
      if (res.success) {
        alert(res.mensaje || "Stock sincronizado con éxito.");
        await reload();
        if (selectedPantallaKardex && selectedPantallaKardex.id_pantalla === idPantalla) {
          if (res.nuevoStock !== undefined) {
            setSelectedPantallaKardex((prev: any) => prev ? ({ ...prev, stock: res.nuevoStock }) : null);
          }
          await loadKardex(selectedPantallaKardex);
        }
      } else {
        alert(res.error || "Error al sincronizar stock.");
      }
    } catch (e: any) {
      alert("Error: " + (e?.message || String(e)));
    } finally {
      setSyncingKnijicoId(null);
    }
  };

  const handleDeletePantalla = async (p: any) => {
    if (confirm("¿Estás seguro de que deseas eliminar esta pantalla?")) {
      const updated = { ...p, eliminado: true };
      await updatePantallaKnijico(p.id_pantalla, updated);
      await reload();
    }
  };

  const handleRestorePantalla = async (p: any) => {
    if (confirm("¿Estás seguro de que deseas restaurar esta pantalla?")) {
      const updated = { ...p, eliminado: false };
      await updatePantallaKnijico(p.id_pantalla, updated);
      await reload();
    }
  };

  const handlePrintKnijicoLabel = async (p: any) => {
    const settings = getPrintSettings();
    if (!settings.stickerPrinter) {
      alert("No has configurado una impresora de etiquetas en Configuración.");
      return;
    }

    const copiesStr = window.prompt(`¿Cuántas copias desea imprimir para el ID #${p.id_pantalla}?`, "1");
    if (copiesStr === null) return;
    const copies = parseInt(copiesStr, 10);
    if (isNaN(copies) || copies <= 0) return;

    const props = {
      type: 'knijico' as const,
      barcodeValue: p.codigo_barras || ("7" + String(p.id_pantalla).padStart(12, "0")),
      description: p.modelo_equipo,
      nombre_lote: p.Lote?.nombre_lote,
      numero_caja: p.numero_caja,
      storeName: storeName || (typeof window !== 'undefined' ? localStorage.getItem('label_company_name') : null) || boundStoreName || "SAIRTECH",
      logoBase64: logo || SAIRTECH_LOGO_BASE64
    };

    const success = await printLabelSilent(settings.stickerPrinter, props, copies);
    if (success) {
      // alert(`Se enviaron ${copies} etiqueta(s) a la impresora.`);
    } else {
      alert("Hubo un problema al imprimir la etiqueta.");
    }
  };

  const handleSearchGlobal = async (pantalla: any) => {
    setGlobalProduct(pantalla);
    setIsGlobalModalOpen(true);
    setLoadingGlobal(true);
    setSolicitarQuantities({});
    const res = await searchGlobalKnijicoStock(pantalla.modelo_equipo);
    if (res.success) {
       const filteredResults = (res.data || []).filter((s: any) => s.tiendaId !== Number(activeStoreId));
       setGlobalStockResults(filteredResults);
    } else {
       setErrorMsg(res.error || "Error buscando disponibilidad");
       setGlobalStockResults([]);
    }
    setLoadingGlobal(false);
  };

  const handleSearchAllSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchAllQuery.trim()) return;
    setGlobalProduct({ modelo_equipo: `Búsqueda: ${searchAllQuery}` });
    setIsSearchAllModalOpen(false);
    setIsGlobalModalOpen(true);
    setLoadingGlobal(true);
    setSolicitarQuantities({});
    const res = await searchGlobalKnijicoStock(searchAllQuery);
    if (res.success) {
       const filteredResults = (res.data || []).filter((s: any) => s.tiendaId !== Number(activeStoreId));
       setGlobalStockResults(filteredResults);
    } else {
       setErrorMsg(res.error || "Error buscando disponibilidad");
       setGlobalStockResults([]);
    }
    setLoadingGlobal(false);
  };

  const handleSolicitar = async (tiendaProveeId: number, maxStock: number, idPantalla: number) => {
    const qty = solicitarQuantities[tiendaProveeId] || 1;
    if (qty <= 0 || qty > maxStock) {
      alert("Cantidad inválida para solicitar.");
      return;
    }

    setSolicitarLoading(tiendaProveeId);
    const res = await crearSolicitudTraslado(
      Number(activeStoreId),
      tiendaProveeId,
      currentUserId || 0,
      qty,
      undefined,
      idPantalla
    );
    setSolicitarLoading(null);

    if (res.success) {
      setSuccessMsg(`Solicitud enviada a la sucursal seleccionada correctamente.`);
      setTimeout(() => setSuccessMsg(""), 4000);
    } else {
      setErrorMsg(res.error || "Ocurrió un error al solicitar.");
      setTimeout(() => setErrorMsg(""), 4000);
    }
  };

  const [debouncedPrices, setDebouncedPrices] = useState({ compra: "", cliente: "", tecnico: "" });
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPrices({
        compra: pantallaForm.precio_compra.toString(),
        cliente: pantallaForm.precio_cliente.toString(),
        tecnico: pantallaForm.precio_tecnico.toString()
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [pantallaForm.precio_compra, pantallaForm.precio_cliente, pantallaForm.precio_tecnico]);

  const showClienteError = debouncedPrices.cliente.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.cliente);
  const showTecnicoError = debouncedPrices.tecnico.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.tecnico);

  const filteredPantallas = pantallas.filter(p => {
    // Si showDeleted es falso, filtramos las eliminadas
    if (!showDeleted && p.eliminado) return false;
    // Si showDeleted es verdadero, SOLO mostramos las eliminadas
    if (showDeleted && !p.eliminado) return false;

    const searchWords = searchTerm.trim().toLowerCase().split(' ').filter(w => w.length > 0);
    const matchesSearch = searchWords.length === 0 || searchWords.every(word => {
      const isKnijico13_0 = /^000\d{10}$/.test(word);
      const wordWith7 = isKnijico13_0 ? '7' + word.substring(1) : undefined;
      const idNum = isKnijico13_0 ? parseInt(word, 10) : undefined;

      return (
        p.modelo_equipo.toLowerCase().includes(word) || 
        (p.codigo_barras && p.codigo_barras.toLowerCase().includes(word)) ||
        (wordWith7 && p.codigo_barras && p.codigo_barras.toLowerCase() === wordWith7) ||
        (idNum !== undefined && p.id_pantalla === idNum) ||
        (p.modelo_base_nombre && p.modelo_base_nombre.toLowerCase().includes(word))
      );
    });
    const matchesLote = selectedLote === "" || p.id_lote.toString() === selectedLote;
    const searchCajaTrim = searchCaja.trim().toLowerCase();
    const matchesCaja = searchCajaTrim === "" || (p.numero_caja && p.numero_caja.toString().toLowerCase().includes(searchCajaTrim));
    return matchesSearch && matchesLote && matchesCaja;
  });

  // Identificar qué pantalla es el "Padre" (la primera/principal) y cuántas hijas tiene por modelo
  const { padrePorModeloMap, conteoPorModeloMap } = useMemo(() => {
    const padreMap = new Map<number, number>();
    const countMap = new Map<number, number>();

    for (const p of pantallas) {
      if (!p.id_modelo_base) continue;
      countMap.set(p.id_modelo_base, (countMap.get(p.id_modelo_base) || 0) + 1);
      if (!padreMap.has(p.id_modelo_base)) {
        padreMap.set(p.id_modelo_base, p.id_pantalla);
      }
    }
    return { padrePorModeloMap: padreMap, conteoPorModeloMap: countMap };
  }, [pantallas]);

  const openLoteModal = (mode: 'create' | 'edit') => {
    if (mode === 'create') {
      setIsLoteEditMode(false);
      setLoteEditId(null);
      setLoteName("");
      setLoteStatus("Activo");
    } else {
      if (!selectedLote) {
        alert("Seleccione un lote en el filtro para editarlo");
        return;
      }
      const lote = lotes.find(l => l.id_lote.toString() === selectedLote);
      if (lote) {
        setIsLoteEditMode(true);
        setLoteEditId(lote.id_lote);
        setLoteName(lote.nombre_lote);
        setLoteStatus(lote.estado || "Activo");
      }
    }
    setIsLoteModalOpen(true);
  };

  const handleSaveLote = async () => {
    if (!loteName) return alert("Ingrese el nombre del lote");
    try {
      if (isLoteEditMode && loteEditId) {
        await editarLoteKnijico(loteEditId, loteName, loteStatus);
      } else {
        await crearLoteKnijico(loteName, storeId);
      }
      setIsLoteModalOpen(false);
    } catch (e) {
      console.error(e);
    }
    await reload();
  };

  const openPantallaModal = (pantalla: any = null) => {
    if (pantalla) {
      setPantallaForm({
        id_pantalla: pantalla.id_pantalla,
        id_lote: pantalla.id_lote.toString(),
        modelo_equipo: pantalla.modelo_equipo,
        numero_caja: pantalla.numero_caja.toString(),
        precio_compra: pantalla.precio_compra.toString(),
        precio_cliente: pantalla.precio_cliente.toString(),
        precio_tecnico: pantalla.precio_tecnico.toString(),
        stock: pantalla.stock.toString(),
        codigo_barras: pantalla.codigo_barras || "",
        estado: pantalla.estado || "Activa"
      });
    } else {
      setPantallaForm({
        id_pantalla: 0,
        id_lote: selectedLote || "",
        modelo_equipo: "",
        numero_caja: "1",
        precio_compra: "",
        precio_cliente: "",
        precio_tecnico: "",
        stock: "0",
        codigo_barras: "",
        estado: "Activa"
      });
    }
    setIsModalOpen(true);
  };

  const handleSavePantalla = async () => {
    if (!pantallaForm.id_lote || !pantallaForm.modelo_equipo || !pantallaForm.precio_compra || !pantallaForm.precio_cliente) {
      return alert("Complete los campos obligatorios");
    }
    if (Number(pantallaForm.precio_compra) > Number(pantallaForm.precio_cliente)) {
      return alert("El precio cliente no puede ser menor al precio costo.");
    }
    if (pantallaForm.precio_tecnico && Number(pantallaForm.precio_compra) > Number(pantallaForm.precio_tecnico)) {
      return alert("El precio técnico no puede ser menor al precio costo.");
    }
    
    const payload = {
      ...pantallaForm,
      IdTienda: storeId,
      ...(currentUserId ? { id_usuario: currentUserId } : {})
    };
    const res = pantallaForm.id_pantalla
      ? await updatePantallaKnijico(pantallaForm.id_pantalla, payload)
      : await createPantallaKnijico(payload);
    if (!res.success) {
      return alert((res as any).error || "Error al guardar la pantalla.");
    }
    setIsModalOpen(false);
    await reload();
  };

  return (
    <div className="pt-6 animate-in fade-in duration-500">
      {/* Mensajes de Alerta Global */}
      {successMsg && (
        <div className="mb-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 p-4 rounded-xl flex items-center shadow-lg shadow-emerald-900/10 animate-in fade-in slide-in-from-top-2">
          <div className="w-2 h-2 bg-emerald-500 rounded-full mr-3 animate-pulse"></div>
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mb-4 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 p-4 rounded-xl flex items-center shadow-lg shadow-rose-900/10 animate-in fade-in slide-in-from-top-2">
          <XCircle className="w-5 h-5 text-rose-500 mr-2" />
          {errorMsg}
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-orange-50 dark:bg-orange-950/20 p-4 rounded-xl border border-orange-200 dark:border-orange-500/20 mb-6 shadow-lg shadow-orange-900/10">
        <div className="flex items-center gap-3">
          <div className="bg-orange-100 dark:bg-orange-500/20 p-3 rounded-lg text-orange-600 dark:text-orange-400 border border-orange-300 dark:border-orange-500/30">
            <Archive size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-orange-600 dark:text-orange-400">Administración de Pantallas Knijico</h2>
            <p className="text-sm text-foreground-muted">Control por Lotes y Cajas Físicas</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={() => handleOpenGestionarPadre(null, "fusionar")} 
            className="flex items-center gap-2 bg-gradient-to-r from-amber-600/20 to-orange-600/20 hover:from-amber-600/30 hover:to-orange-600/30 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-3.5 py-2 rounded-lg font-bold text-sm transition-all shadow-sm"
            title="Fusionar dos modelos padres similares"
          >
            <GitMerge size={16} /> Fusionar Padres
          </button>
          <button 
            onClick={() => setIsImprimirCajaOpen(true)} 
            className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm"
            title="Imprimir etiqueta térmica de Carátula de Caja (Ej. L8 - C1)"
          >
            <Printer size={18} /> Imprimir Carátula de Caja
          </button>
          <button onClick={async () => {
            const { generarPdfKnijico } = await import("./PdfKnijicoGenerator");
            generarPdfKnijico(pantallas, lotes);
          }} className="flex items-center gap-2 bg-rose-500/80 hover:bg-rose-400 text-foreground px-4 py-2 rounded-lg font-medium transition-colors">
            <FileText size={18} /> PDF Lotes
          </button>
          <button onClick={() => openPantallaModal()} className="flex items-center gap-2 bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-lg font-medium transition-colors">
            <Plus size={18} /> Crear Pantalla
          </button>
        </div>
      </div>

      {/* Sub-Tabs de Modo de Vista */}
      <div className="flex items-center gap-2 p-1.5 bg-slate-200/70 dark:bg-slate-900/70 rounded-2xl border border-slate-300 dark:border-slate-800 w-fit mb-6 shadow-sm">
        <button
          type="button"
          onClick={() => setModoVista("lotes")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all ${
            modoVista === "lotes"
              ? "bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow font-bold"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          }`}
        >
          <Archive size={16} />
          Por Lotes y Cajas Físicas
        </button>
        <button
          type="button"
          onClick={() => setModoVista("consolidado")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all ${
            modoVista === "consolidado"
              ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-600/30 font-bold"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          }`}
        >
          <ShoppingCart size={16} />
          Vista Consolidada (Para Pedidos)
          <span className="px-2 py-0.5 text-[10px] uppercase tracking-wider rounded-full bg-black/20 text-white font-black border border-white/20">
            Catálogo Maestro
          </span>
        </button>
      </div>

      {modoVista === "consolidado" ? (
        <VistaConsolidadaKnijico storeId={storeId} />
      ) : (
        <div className="flex flex-col lg:flex-row gap-6">
        {/* SIDEBAR GESTION LOTES */}
        <div className="w-full lg:w-1/4 space-y-4">
          <div className="glass-panel p-5 rounded-xl border border-[var(--surface-border)] bg-background">
            <h3 className="font-bold text-foreground mb-4 flex items-center gap-2"><Settings size={18} className="text-orange-600 dark:text-orange-400"/> Gestión de Lotes</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-foreground-muted mb-1">Filtrar por Lote:</label>
                <select 
                  value={selectedLote} 
                  onChange={(e) => setSelectedLote(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground outline-none focus:border-orange-500"
                >
                  <option value="">Todos los Lotes</option>
                  {lotes.map(l => (
                    <option key={l.id_lote} value={l.id_lote}>{l.nombre_lote} - {l.estado}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2">
                <button onClick={() => openLoteModal('create')} className="flex-1 bg-emerald-600/80 hover:bg-emerald-500 text-foreground py-2 rounded-lg font-medium text-sm transition-colors">
                  Crear
                </button>
                <button onClick={() => openLoteModal('edit')} className="flex-1 bg-blue-600/80 hover:bg-blue-500 text-foreground py-2 rounded-lg font-medium text-sm transition-colors">
                  Editar
                </button>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-4">
              <div>
                <label className="block text-sm text-foreground-muted mb-1">Buscar Modelo / Código:</label>
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-2.5 text-foreground-muted" />
                  <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Ej: LCD IPHONE X..."
                    className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg pl-9 pr-3 py-2 text-foreground outline-none focus:border-orange-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm text-foreground-muted mb-1">Buscar por Caja:</label>
                <div className="relative">
                  <PackageSearch size={16} className="absolute left-3 top-2.5 text-foreground-muted" />
                  <input 
                    type="text" 
                    value={searchCaja}
                    onChange={(e) => setSearchCaja(e.target.value)}
                    placeholder="Ej: 1, 2, A..."
                    className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg pl-9 pr-3 py-2 text-foreground outline-none focus:border-orange-500"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <input 
                  type="checkbox" 
                  id="showDeletedKnijico"
                  checked={showDeleted}
                  onChange={(e) => setShowDeleted(e.target.checked)}
                  className="w-4 h-4 text-orange-500 rounded border-slate-300 focus:ring-orange-500"
                />
                <label htmlFor="showDeletedKnijico" className="text-sm text-foreground-muted cursor-pointer">
                  Mostrar eliminadas
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* TABLA PANTALLAS */}
        <div className="w-full lg:w-3/4">
          <div className="glass-panel rounded-xl border border-[var(--surface-border)] bg-background pb-32">
            <>
              
              <div className="md:hidden flex flex-col gap-4 p-4">
                {filteredPantallas.length === 0 ? (
                  <div className="text-center p-8 text-foreground-muted bg-white dark:bg-black/20 rounded-xl border border-[var(--surface-border)]">No hay resultados</div>
                ) : (
                  filteredPantallas.map(p => {
                    const isPadre = !!p.id_modelo_base && padrePorModeloMap.get(p.id_modelo_base) === p.id_pantalla;
                    const totalHijas = (p.id_modelo_base ? conteoPorModeloMap.get(p.id_modelo_base) || 1 : 1) - 1;

                    return (
                    <div key={p.id_pantalla} className="bg-white dark:bg-black/20 border border-[var(--surface-border)] rounded-2xl p-4 shadow-sm flex flex-col gap-3 relative">
                      
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs font-bold text-orange-500 mb-1">{p.Lote?.nombre_lote || 'Sin Lote'} | Caja {p.numero_caja}</div>
                          <div className="text-sm font-bold text-foreground leading-tight">{p.modelo_equipo}</div>
                          {p.modelo_base_nombre ? (
                            isPadre ? (
                              <button 
                                type="button"
                                onClick={() => handleOpenGestionarPadre(p)}
                                className="mt-1.5 text-[11px] font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 active:scale-95 transition-transform"
                                title={`Este registro es el Producto Padre del modelo "${p.modelo_base_nombre}"${totalHijas > 0 ? ` (${totalHijas} ${totalHijas === 1 ? 'hija vinculada' : 'hijas vinculadas'})` : ''}. Clic para gestionar.`}
                              >
                                <Crown size={12} className="text-amber-500" />
                                <span>Producto Padre: {p.modelo_base_nombre}</span>
                                {totalHijas > 0 && (
                                  <span className="text-[9px] px-1 py-0.2 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 font-extrabold">
                                    +{totalHijas} {totalHijas === 1 ? 'hija' : 'hijas'}
                                  </span>
                                )}
                              </button>
                            ) : (
                              <button 
                                type="button"
                                onClick={() => handleOpenGestionarPadre(p)}
                                className="mt-1.5 text-[11px] font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-500 dark:text-orange-400 border border-orange-500/20 active:scale-95 transition-transform"
                                title={`Esta pantalla física (#${p.id_pantalla}) es hija del Modelo Maestro "${p.modelo_base_nombre}". Clic para reasignar.`}
                              >
                                <Link2 size={12} /> Hija de: {p.modelo_base_nombre}
                              </button>
                            )
                          ) : (
                            <button 
                              type="button"
                              onClick={() => handleOpenGestionarPadre(p)}
                              className="mt-1.5 text-[10px] font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20 active:scale-95 transition-transform"
                              title="Pantalla sin modelo padre asignado. Clic para asignar."
                            >
                              <Crown size={11} /> Sin Padre (Asignar)
                            </button>
                          )}
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 mt-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
                        <div>
                          <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider">Precio Técnico</p>
                          <p className="text-sm font-black text-blue-600 dark:text-blue-400">L. {Number(p.precio_tecnico).toFixed(2)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider">Stock</p>
                          <p className={`text-sm font-black ${p.stock > 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                            {p.stock}
                          </p>
                        </div>
                      </div>

                      {/* Acciones Móviles */}
                      <div className="flex gap-2 mt-2">
                        <button 
                          onClick={() => openPantallaModal(p)}
                          className="w-12 h-12 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground-muted rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button 
                          onClick={() => handleOpenKardex(p)}
                          className="flex-1 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex justify-center items-center gap-1 shadow-lg shadow-blue-500/20 active:scale-95 transition-transform"
                        >
                          <History size={16} /> Movimientos
                        </button>
                      </div>
                    </div>
                    );
                  })
                )}
              </div>

<table className="w-full text-left border-collapse hidden md:table">
                <thead>
                  <tr className="border-b border-[var(--surface-border)] bg-background">
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm">ID / LOTE</th>
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm">MODELO FÍSICO (CAJA) Y SU MODELO PADRE</th>
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm">P. COSTO</th>
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm">P. CLIENTE</th>
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm">P. TÉCNICO</th>
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm text-center">STOCK</th>
                    <th className="p-4 text-blue-600 dark:text-blue-400 font-semibold text-sm text-center">ACCIONES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--surface-border)]">
                  {filteredPantallas.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-16 text-center text-foreground-muted">
                        <div className="flex flex-col items-center justify-center opacity-70">
                          <div className="bg-slate-100 dark:bg-white/5 p-5 rounded-full mb-4 inline-flex">
                            <PackageSearch size={48} className="text-foreground-muted" />
                          </div>
                          <p className="text-lg font-medium">No se encontraron pantallas.</p>
                          <p className="text-sm mt-1">Prueba con otros términos de búsqueda.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredPantallas.map((p) => {
                      const isPadre = !!p.id_modelo_base && padrePorModeloMap.get(p.id_modelo_base) === p.id_pantalla;
                      const totalHijas = (p.id_modelo_base ? conteoPorModeloMap.get(p.id_modelo_base) || 1 : 1) - 1;

                      return (
                      <tr key={p.id_pantalla} className={`hover:bg-orange-950/10 transition-colors ${activeMenuId === p.id_pantalla ? 'relative z-50' : ''} ${p.estado !== 'Activa' ? 'opacity-75' : ''}`}>
                        <td className="p-4">
                          <div className="flex flex-col">
                            <span className="text-foreground font-bold text-sm">#{p.id_pantalla}</span>
                            <span className="text-orange-600 dark:text-orange-400 text-xs font-semibold">{p.Lote?.nombre_lote}</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-foreground font-bold">{p.modelo_equipo}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                L{p.Lote?.nombre_lote ? p.Lote.nombre_lote.replace(/Lote\s*/i, '') : p.id_lote} C{p.numero_caja}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              {p.modelo_base_nombre ? (
                                isPadre ? (
                                  <button 
                                    type="button"
                                    onClick={() => handleOpenGestionarPadre(p)}
                                    className="text-[11px] font-bold inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 hover:bg-amber-500/20 transition-colors"
                                    title={`Este registro es el Producto Padre del modelo "${p.modelo_base_nombre}"${totalHijas > 0 ? ` (${totalHijas} ${totalHijas === 1 ? 'hija vinculada' : 'hijas vinculadas'})` : ''}. Clic para gestionar.`}
                                  >
                                    <Crown size={12} className="text-amber-500" />
                                    <span>Producto Padre:</span>
                                    <span className="font-semibold">{p.modelo_base_nombre}</span>
                                    {totalHijas > 0 && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 font-extrabold ml-0.5">
                                        +{totalHijas} {totalHijas === 1 ? 'hija' : 'hijas'}
                                      </span>
                                    )}
                                  </button>
                                ) : (
                                  <button 
                                    type="button"
                                    onClick={() => handleOpenGestionarPadre(p)}
                                    className="text-[11px] font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-500 dark:text-orange-400 border border-orange-500/20 hover:bg-orange-500/20 transition-colors"
                                    title={`Esta pantalla física (#${p.id_pantalla}) es hija del Modelo Maestro "${p.modelo_base_nombre}". Clic para reasignar.`}
                                  >
                                    <Link2 size={12} className="text-orange-500" />
                                    <span>Hija de:</span>
                                    <span className="font-semibold">{p.modelo_base_nombre}</span>
                                  </button>
                                )
                              ) : (
                                <button 
                                  type="button"
                                  onClick={() => handleOpenGestionarPadre(p)}
                                  className="text-[10px] font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition-colors"
                                  title="Pantalla sin modelo padre asignado. Clic para asignar."
                                >
                                  <Crown size={11} className="text-rose-400" />
                                  Sin Padre (Asignar)
                                </button>
                              )}
                              <span className="text-foreground-muted text-xs">
                                Caja: {p.numero_caja} {p.codigo_barras ? ` | CB: ${p.codigo_barras}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-foreground-muted font-medium text-sm">L. {Number(p.precio_compra).toFixed(2)}</td>
                        <td className="p-4 text-emerald-600 dark:text-emerald-400 font-bold text-sm">L. {Number(p.precio_cliente).toFixed(2)}</td>
                        <td className="p-4 text-cyan-400 font-medium text-sm">L. {Number(p.precio_tecnico).toFixed(2)}</td>
                        <td className="p-4 text-center">
                          <div className={`inline-block px-3 py-1 rounded-full font-bold text-sm ${
                            p.stock <= 0 
                              ? 'bg-orange-500/20 text-orange-500 border border-orange-500/30'
                              : p.stock <= 2 
                                ? 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 border border-yellow-500/30' 
                                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          }`}>
                            {p.stock}
                          </div>
                        </td>
                        <td className="p-4 text-center relative">
                          <button onClick={() => setActiveMenuId(activeMenuId === p.id_pantalla ? null : p.id_pantalla)} className="p-2 hover:bg-[var(--surface-border)] rounded-lg transition-colors text-foreground-muted focus:outline-none">
                            <MoreVertical size={20} />
                          </button>
                          {activeMenuId === p.id_pantalla && (
                            <>
                              <div className="fixed inset-0 z-[9990]" onClick={() => setActiveMenuId(null)}></div>
                              <div ref={menuRef} className="absolute right-8 top-8 w-56 bg-white dark:bg-slate-900 border border-[var(--surface-border)] rounded-xl shadow-2xl z-[9999] overflow-hidden flex flex-col py-1 animate-in slide-in-from-top-2">
                                <button onClick={() => { setActiveMenuId(null); handleSearchGlobal(p); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors">
                                    <MapPin size={16} className="mr-3 text-blue-500"/> Disponibilidad Global
                                </button>
                                {!p.isGhost && (
                                  <>
                                    <button onClick={() => { setActiveMenuId(null); handlePrintKnijicoLabel(p); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors border-t border-[var(--surface-border)]">
                                      <Printer size={16} className="mr-3 text-foreground-muted"/> Imprimir Etiqueta
                                    </button>
                                    <button onClick={() => { setActiveMenuId(null); handleOpenGestionarPadre(p); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-orange-500/10 hover:text-orange-400 w-full text-left transition-colors border-t border-[var(--surface-border)]">
                                      <Crown size={16} className="mr-3 text-orange-500"/> Cambiar Producto Padre
                                    </button>
                                    <button onClick={() => { setActiveMenuId(null); openPantallaModal(p); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors border-t border-[var(--surface-border)]">
                                      <Edit2 size={16} className="mr-3 text-blue-500"/> Editar
                                    </button>
                                    <button onClick={() => { setActiveMenuId(null); handleOpenKardex(p); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors">
                                      <History size={16} className="mr-3 text-orange-500"/> Kardex / Movimientos
                                    </button>
                                    <button 
                                      onClick={() => { setActiveMenuId(null); handleSincronizarKnijico(p.id_pantalla); }} 
                                      className="flex items-center px-4 py-3 text-sm text-blue-500 dark:text-blue-400 hover:bg-blue-500/10 w-full text-left transition-colors border-t border-[var(--surface-border)] font-medium"
                                    >
                                      <RefreshCw size={16} className={`mr-3 text-blue-500 ${syncingKnijicoId === p.id_pantalla ? 'animate-spin' : ''}`}/> 🔄 Sincronizar Stock
                                    </button>
                                    {p.eliminado ? (
                                      <button onClick={() => { setActiveMenuId(null); handleRestorePantalla(p); }} className="flex items-center px-4 py-3 text-sm text-green-500 hover:bg-green-500/10 w-full text-left transition-colors border-t border-[var(--surface-border)]">
                                        <Archive size={16} className="mr-3"/> Restaurar
                                      </button>
                                    ) : (
                                      <button onClick={() => { setActiveMenuId(null); handleDeletePantalla(p); }} className="flex items-center px-4 py-3 text-sm text-red-400 hover:bg-rose-400/10 w-full text-left transition-colors border-t border-[var(--surface-border)]">
                                        <Archive size={16} className="mr-3"/> Eliminar
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </>
          </div>
        </div>
      </div>
      )}

      {/* MODAL LOTE */}
      {isLoteModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-background border border-orange-300 dark:border-orange-500/30 rounded-xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-xl font-bold text-foreground mb-4">{isLoteEditMode ? 'Editar Lote' : 'Crear Nuevo Lote'}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-foreground-muted text-sm mb-1">Número de Lote</label>
                <div className="relative">
                  <span className="absolute left-4 top-2 text-foreground-muted">LOTE</span>
                  <input 
                    type="number" min="0" onKeyDown={(e) => { if (e.key === '-' || e.key === 'e') e.preventDefault(); }} value={loteName.replace('LOTE ', '')} onChange={e => setLoteName(e.target.value)}
                    placeholder="Ej: 8"
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg pl-14 pr-4 py-2 text-foreground focus:border-orange-500 outline-none"
                  />
                </div>
              </div>
              {isLoteEditMode && (
                <div>
                  <label className="block text-foreground-muted text-sm mb-1">Estado</label>
                  <select 
                    value={loteStatus} onChange={e => setLoteStatus(e.target.value)}
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:border-orange-500 outline-none"
                  >
                    <option value="Activo">Activo</option>
                    <option value="Oculto">Oculto / Archivado</option>
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setIsLoteModalOpen(false)} className="px-4 py-2 rounded-lg text-foreground-muted hover:text-white transition-colors">Cancelar</button>
              <button onClick={handleSaveLote} className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white font-medium transition-colors">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PANTALLA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in overflow-y-auto pt-10 pb-10">
          <div className="bg-background border border-orange-300 dark:border-orange-500/30 rounded-xl p-6 w-full max-w-2xl shadow-2xl my-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <span className="bg-orange-100 dark:bg-orange-500/20 p-2 rounded-lg text-orange-600 dark:text-orange-400"><Archive size={20}/></span>
                {pantallaForm.id_pantalla ? 'Editar Pantalla Knijico' : 'Nueva Pantalla Knijico'}
              </h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-foreground-muted text-sm font-medium mb-1">Lote *</label>
                <select 
                  value={pantallaForm.id_lote} onChange={(e) => setPantallaForm({...pantallaForm, id_lote: e.target.value})}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-orange-500"
                >
                  <option value="">Seleccione Lote</option>
                  {lotes.map(l => <option key={l.id_lote} value={l.id_lote}>{l.nombre_lote}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-foreground-muted text-sm font-medium mb-1">Número de Caja Física</label>
                <input 
                  type="number" min="1" onKeyDown={(e) => { if (e.key === '-' || e.key === 'e' || e.key === '.') e.preventDefault(); }} value={pantallaForm.numero_caja} onChange={(e) => setPantallaForm({...pantallaForm, numero_caja: e.target.value})}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-orange-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-foreground-muted text-sm font-medium mb-1">Modelo de Pantalla *</label>
                <input 
                  type="text" value={pantallaForm.modelo_equipo} onChange={(e) => setPantallaForm({...pantallaForm, modelo_equipo: e.target.value})}
                  placeholder="Ej: LCD KNIJICO IPHONE XS MAX OLED HARD"
                  list="lista-modelos-maestros"
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-orange-500"
                />
                <datalist id="lista-modelos-maestros">
                  {modelosMaestros.map(m => (
                    <option key={m.id_modelo_base} value={m.nombre_oficial}>
                      {m.marca} ({m.calidad})
                    </option>
                  ))}
                </datalist>
                <p className="text-xs text-foreground-muted mt-1.5 flex items-center gap-1">
                  <span>💡</span> Sugerencia: Puedes escribir o seleccionar un modelo del catálogo maestro para consolidar automáticamente los pedidos.
                </p>
              </div>
              <div className="md:col-span-2">
                <label className="block text-foreground-muted text-sm font-medium mb-1">Código de Barras (Opcional)</label>
                <input 
                  type="text" value={pantallaForm.codigo_barras} onChange={(e) => setPantallaForm({...pantallaForm, codigo_barras: e.target.value})}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-foreground-muted text-sm font-medium mb-1">Precio Costo (L.) *</label>
                <input 
                  type="number" step="0.01" min="0" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={pantallaForm.precio_compra} onChange={(e) => setPantallaForm({...pantallaForm, precio_compra: e.target.value})}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-foreground-muted text-sm font-medium mb-1">
                  {pantallaForm.id_pantalla ? 'Stock Actual' : 'Stock Inicial'}
                </label>
                <input 
                  type="number" 
                  min="0" 
                  disabled={Boolean(pantallaForm.id_pantalla)}
                  readOnly={Boolean(pantallaForm.id_pantalla)}
                  onKeyDown={(e) => { if (e.key === '-' || e.key === 'e' || e.key === '.') e.preventDefault(); }} 
                  value={pantallaForm.stock} 
                  onChange={(e) => {
                    if (pantallaForm.id_pantalla) return;
                    setPantallaForm({...pantallaForm, stock: e.target.value});
                  }}
                  className={`w-full border border-[var(--surface-border)] rounded-lg px-4 py-2.5 focus:outline-none ${
                    pantallaForm.id_pantalla
                      ? 'bg-slate-100 dark:bg-black/60 text-foreground-muted font-bold cursor-not-allowed opacity-75'
                      : 'bg-white dark:bg-black/40 text-foreground focus:border-orange-500'
                  }`}
                />
                {Boolean(pantallaForm.id_pantalla) && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                    El stock de un producto existente solo se puede modificar a través de Compras, Ventas o Ajustes de Kardex.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-foreground-muted text-sm font-medium mb-1">Precio Cliente Final (L.) *</label>
                <input 
                  type="number" step="0.01" min="0" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={pantallaForm.precio_cliente} onChange={(e) => setPantallaForm({...pantallaForm, precio_cliente: e.target.value})}
                  className={`w-full bg-white dark:bg-black/40 border rounded-lg px-4 py-2.5 text-foreground focus:outline-none ${showClienteError ? 'border-red-500 focus:border-red-500' : 'border-[var(--surface-border)] focus:border-orange-500'}`}
                />
                {showClienteError && <p className="text-red-400 text-xs mt-1">Error: Menor a costo.</p>}
              </div>
              <div>
                <label className="block text-foreground-muted text-sm font-medium mb-1">Precio Técnico/Mayor (L.)</label>
                <input 
                  type="number" step="0.01" min="0" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={pantallaForm.precio_tecnico} onChange={(e) => setPantallaForm({...pantallaForm, precio_tecnico: e.target.value})}
                  className={`w-full bg-white dark:bg-black/40 border rounded-lg px-4 py-2.5 text-foreground focus:outline-none ${showTecnicoError ? 'border-red-500 focus:border-red-500' : 'border-[var(--surface-border)] focus:border-orange-500'}`}
                />
                {showTecnicoError && <p className="text-red-400 text-xs mt-1">Error: Menor a costo.</p>}
              </div>
              
              {pantallaForm.id_pantalla !== 0 && (
                <div className="md:col-span-2">
                  <label className="block text-foreground-muted text-sm font-medium mb-1">Estado</label>
                  <select 
                    value={pantallaForm.estado} onChange={(e) => setPantallaForm({...pantallaForm, estado: e.target.value})}
                    className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-orange-500"
                  >
                    <option value="Activa">Activa</option>
                    <option value="Oculta">Oculta / Eliminada</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-[var(--surface-border)]">
              <button onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 rounded-lg text-foreground-muted hover:text-white hover:bg-[var(--surface-border)] transition-colors">Cancelar</button>
              <button onClick={handleSavePantalla} className="px-6 py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-bold transition-colors shadow-lg shadow-orange-900/20">
                Guardar Pantalla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Stock Modal */}
      {isGlobalModalOpen && globalProduct && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-lg shadow-2xl relative flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-xl font-bold flex items-center text-foreground">
                  <MapPin size={24} className="mr-2 text-blue-500" />
                  Disponibilidad Global
                </h3>
                <p className="text-sm text-foreground-muted mt-1">{globalProduct.modelo_equipo}</p>
              </div>
              <button onClick={() => setIsGlobalModalOpen(false)} className="text-foreground-muted hover:text-foreground bg-slate-100 dark:bg-white/10 p-2 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 pr-2">
              {loadingGlobal ? (
                <div className="flex justify-center p-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : globalStockResults.length === 0 ? (
                <div className="text-center p-8 bg-slate-50 dark:bg-black/30 rounded-lg border border-[var(--surface-border)]">
                  <p className="text-foreground-muted">Este producto no tiene stock en ninguna sucursal.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {globalStockResults.map((store, i) => (
                    <div key={i} className={`flex flex-col gap-3 p-4 rounded-xl border ${store.tiendaId === activeStoreId ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-slate-50 dark:bg-black/30 border-[var(--surface-border)]'}`}>
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-bold text-foreground text-lg">{store.tienda.split(' (Lote')[0]}</h4>
                          <p className="text-sm font-medium text-blue-600 dark:text-blue-400 mt-0.5">{store.modelo_equipo}</p>
                          <p className="text-xs font-semibold text-foreground-muted mt-1 bg-[var(--surface-border)]/50 inline-block px-2 py-0.5 rounded">
                            Lote: {store.tienda.match(/Lote: (.*?) -/)?.[1] || 'Global'} | Caja: {store.tienda.match(/Caja: (.*?)\)/)?.[1] || '1'}
                          </p>
                          {store.tiendaId === activeStoreId && <span className="text-xs font-bold text-emerald-500 uppercase ml-2">Sucursal Actual</span>}
                        </div>
                        <div className="text-right">
                          <span className="text-3xl font-black text-blue-500">{store.stock}</span>
                          <p className="text-xs text-foreground-muted uppercase tracking-wider font-bold">Unidades</p>
                        </div>
                      </div>
                      
                      {store.tiendaId !== activeStoreId && store.stock > 0 && (
                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--surface-border)]">
                          <label className="text-xs font-bold text-foreground-muted uppercase">Solicitar:</label>
                          <input 
                            type="number" 
                            min={1} 
                            max={store.stock}
                            value={solicitarQuantities[store.tiendaId] || 1}
                            onChange={(e) => setSolicitarQuantities(prev => ({ ...prev, [store.tiendaId]: parseInt(e.target.value) }))}
                            className="w-16 bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-md px-2 py-1 text-sm text-center focus:outline-none focus:border-blue-500"
                          />
                          <button 
                            onClick={() => handleSolicitar(store.tiendaId, store.stock, store.id_pantalla_sample)}
                            disabled={solicitarLoading === store.tiendaId}
                            className="px-4 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 dark:bg-blue-900/30 dark:hover:bg-blue-800/40 dark:text-blue-400 rounded-lg text-sm font-bold transition-colors flex items-center disabled:opacity-50"
                          >
                            {solicitarLoading === store.tiendaId ? 'Enviando...' : 'Solicitar'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            <div className="mt-6 pt-4 border-t border-[var(--surface-border)] flex justify-end">
              <button onClick={() => setIsGlobalModalOpen(false)} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold transition-colors shadow-lg shadow-blue-500/20">
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Buscar Todas las Tiendas Modal */}
      {isSearchAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-md shadow-2xl relative">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold flex items-center text-foreground">
                <Search size={24} className="mr-2 text-blue-500" />
                Buscar Pantalla
              </h3>
              <button onClick={() => setIsSearchAllModalOpen(false)} className="text-foreground-muted hover:text-foreground bg-slate-100 dark:bg-white/10 p-2 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSearchAllSubmit}>
              <div className="mb-6">
                <label className="block text-sm font-medium text-foreground-muted mb-2">
                  Modelo o Nombre a buscar en otras tiendas
                </label>
                <input
                  type="text"
                  autoFocus
                  value={searchAllQuery}
                  onChange={(e) => setSearchAllQuery(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-blue-500"
                  placeholder="Ej. IPHONE 11"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[var(--surface-border)]">
                <button type="button" onClick={() => setIsSearchAllModalOpen(false)} className="px-6 py-2 rounded-lg text-foreground-muted hover:text-white hover:bg-[var(--surface-border)] transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={!searchAllQuery.trim()} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold transition-colors disabled:opacity-50 flex items-center gap-2">
                  <Search size={18} /> Buscar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KARDEX KNIJICO */}
      {isKardexModalOpen && selectedPantallaKardex && (
        <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-background/95 backdrop-blur-xl border border-white/20 dark:border-white/10 rounded-3xl shadow-[0_0_40px_rgba(0,0,0,0.3)] w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
            
            {/* Header del Modal */}
            <div className="flex justify-between items-center p-6 border-b border-[var(--surface-border)] bg-gradient-to-r from-blue-500/10 via-transparent to-transparent">
              <div className="flex items-center gap-4">
                <div className="bg-blue-500/20 p-3 rounded-2xl">
                  <History className="text-blue-500" size={28} />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-foreground tracking-tight">Kardex de Movimientos</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{selectedPantallaKardex.modelo_equipo}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface-border)] text-foreground-muted font-semibold">L{selectedPantallaKardex.Lote?.nombre_lote ? selectedPantallaKardex.Lote.nombre_lote.replace(/Lote\s*/i, '') : selectedPantallaKardex.id_lote} C{selectedPantallaKardex.numero_caja}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-black/50 text-foreground-muted font-mono">ID: {selectedPantallaKardex.id_pantalla}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => handleSincronizarKnijico(selectedPantallaKardex.id_pantalla)}
                  disabled={syncingKnijicoId !== null}
                  className="bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 px-3 py-2 rounded-xl font-medium transition-colors text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  title="Sincronizar stock con el Kardex"
                >
                  <RefreshCw size={13} className={syncingKnijicoId === selectedPantallaKardex.id_pantalla ? "animate-spin" : ""} />
                  <span>{syncingKnijicoId === selectedPantallaKardex.id_pantalla ? "Sincronizando..." : "🔄 Sincronizar Stock"}</span>
                </button>
                <button onClick={() => setIsKardexModalOpen(false)} className="text-foreground-muted hover:text-red-500 hover:bg-red-500/10 transition-all p-2.5 rounded-xl">
                  <X size={24} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-8">
              
              {/* Formulario de Registro */}
              <div className="md:col-span-4 flex flex-col gap-6">
                <div className="bg-slate-50 dark:bg-black/20 border border-[var(--surface-border)] rounded-2xl p-5 shadow-sm">
                  <h4 className="font-black text-foreground mb-4 flex items-center gap-2">
                    <Plus size={18} className="text-emerald-500"/>
                    Registrar Movimiento
                  </h4>
                  <form onSubmit={handleSaveMovement} className="space-y-4">
                    {kardexError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium leading-relaxed"
                      >
                        <XCircle size={16} className="shrink-0 mt-0.5 text-rose-500" />
                        <div className="flex-1 min-w-0 break-words select-text">
                          <p className="font-bold text-rose-600 dark:text-rose-400 mb-0.5">No se pudo registrar el movimiento</p>
                          <p>{kardexError}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setKardexError(null)}
                          className="shrink-0 text-rose-500/70 hover:text-rose-600 dark:hover:text-rose-300 p-0.5 rounded"
                          aria-label="Cerrar error"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5">Tipo de Movimiento</label>
                      <select 
                        value={kardexForm.tipo} 
                        onChange={e => { setKardexError(null); setKardexForm({...kardexForm, tipo: e.target.value}); }}
                        className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      >
                        <option value="Entrada">Entrada (+)</option>
                        <option value="Salida">Salida (-)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5">Cantidad</label>
                      <input 
                        type="number" min="1" 
                        value={kardexForm.cantidad} 
                        onChange={e => { setKardexError(null); setKardexForm({...kardexForm, cantidad: parseInt(e.target.value) || 1}); }}
                        className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5">Observación/Referencia</label>
                      <input 
                        type="text" required
                        value={kardexForm.observacion} 
                        onChange={e => { setKardexError(null); setKardexForm({...kardexForm, observacion: e.target.value}); }}
                        placeholder="Ej. Ajuste de inventario..."
                        className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5">PIN Autorización (Admin/Gerente)</label>
                      <input 
                        type="password" required
                        value={kardexForm.pin} 
                        onChange={e => { setKardexError(null); setKardexForm({...kardexForm, pin: e.target.value}); }}
                        placeholder="****"
                        className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-medium focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      />
                    </div>
                    <button 
                      type="submit" 
                      disabled={isKardexLoading}
                      className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/25 text-white font-bold py-3.5 rounded-xl transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100 mt-6 flex items-center justify-center gap-2"
                    >
                      {isKardexLoading ? <span className="animate-pulse">Guardando...</span> : "Firmar y Guardar"}
                    </button>
                  </form>
                </div>
              </div>

              {/* Historial */}
              <div className="md:col-span-8 flex flex-col h-full">
                <h4 className="font-black text-foreground mb-4 text-lg">Historial Reciente</h4>
                {isKardexLoading && kardexHistory.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-black/20 rounded-3xl border border-[var(--surface-border)] h-64">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500 mb-4"></div>
                    <p className="text-foreground-muted font-medium">Cargando movimientos...</p>
                  </div>
                ) : (
                  <div className="bg-slate-50/50 dark:bg-black/20 rounded-3xl border border-[var(--surface-border)] overflow-hidden flex-1 shadow-inner">
                    <div className="overflow-x-auto h-full max-h-[50vh]">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead className="sticky top-0 bg-white/90 dark:bg-black/90 backdrop-blur-md z-10 shadow-sm">
                          <tr className="border-b border-[var(--surface-border)]">
                            <th className="p-4 font-bold text-foreground-muted uppercase tracking-wider text-xs">Fecha/Hora</th>
                            <th className="p-4 font-bold text-foreground-muted uppercase tracking-wider text-xs">Usuario</th>
                            <th className="p-4 font-bold text-foreground-muted uppercase tracking-wider text-xs">Movimiento</th>
                            <th className="p-4 font-bold text-foreground-muted uppercase tracking-wider text-xs text-center">Cant.</th>
                            <th className="p-4 font-bold text-foreground-muted uppercase tracking-wider text-xs text-center">Stock</th>
                            <th className="p-4 font-bold text-foreground-muted uppercase tracking-wider text-xs">Obs.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--surface-border)]/50">
                          {kardexHistory.length === 0 ? (
                            <tr><td colSpan={6} className="p-10 text-center text-foreground-muted font-medium">No hay movimientos registrados para esta sucursal.</td></tr>
                          ) : (
                            kardexHistory.map(h => {
                              const tipoUpper = (h.tipo || '').toUpperCase();
                              const esSalida = tipoUpper.includes('SALIDA') || tipoUpper.includes('EGRESO') || tipoUpper.includes('VENTA');
                              const esEntrada = !esSalida && (tipoUpper.includes('ENTRADA') || tipoUpper.includes('INGRESO') || tipoUpper.includes('INVENTARIO_INICIAL') || tipoUpper.includes('INICIAL'));
                              const cantAbs = Math.abs(Number(h.cantidad) || 0);
                              return (
                              <tr key={h.id} className="hover:bg-white dark:hover:bg-white/5 transition-all group">
                                <td className="p-4 text-foreground-muted font-medium whitespace-nowrap">{new Date(h.fecha).toLocaleString()}</td>
                                <td className="p-4 font-bold text-foreground">{h.usuario}</td>
                                <td className="p-4">
                                  <span className={`px-3 py-1 rounded-full text-xs font-black tracking-wide ${
                                    esEntrada ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' 
                                    : esSalida ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                  }`}>
                                    {h.tipo}
                                  </span>
                                </td>
                                <td className="p-4 text-center font-black text-foreground text-base">
                                  <span className={esSalida ? 'text-rose-500' : 'text-emerald-500'}>
                                    {esSalida ? `-${cantAbs}` : `+${cantAbs}`}
                                  </span>
                                </td>
                                <td className="p-4 text-center font-bold text-foreground-muted group-hover:text-foreground transition-colors">{h.stockRestante}</td>
                                <td className="p-4 text-xs font-medium text-foreground-muted max-w-[200px] truncate" title={h.observacion}>{h.observacion}</td>
                              </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GESTIONAR PRODUCTO PADRE (JERARQUÍA / FUSIÓN) */}
      <GestionarPadreKnijicoModal
        isOpen={isGestionarPadreModalOpen}
        onClose={() => setIsGestionarPadreModalOpen(false)}
        onSuccess={async () => {
          await reload();
        }}
        pantalla={selectedPantallaPadre}
        modoInicial={padreModalModo}
        idPadreInicial={padreModalIdPadre}
      />

      {/* MODAL IMPRIMIR CARÁTULA DE CAJA */}
      <ImprimirCajaModal
        isOpen={isImprimirCajaOpen}
        onClose={() => setIsImprimirCajaOpen(false)}
        defaultLote={
          selectedLote
            ? lotes.find((l) => l.id_lote.toString() === selectedLote)?.nombre_lote || ""
            : ""
        }
        defaultCaja={searchCaja || ""}
      />

    </div>
  );
}
