"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { 
  Search, ScanLine, AlertTriangle, CheckCircle2, TrendingUp, TrendingDown, 
  RotateCcw, ShieldCheck, MapPin, Store, RefreshCw, Barcode, HelpCircle, 
  Layers, Package, Check, ArrowRight, Sparkles, Filter, EyeOff, ArrowRightLeft,
  X, AlertOctagon, CheckSquare, History, Smartphone, QrCode, Wifi, PowerOff
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getTiendas, getUbicaciones, getProductosPorUbicacion, aplicarAjusteAuditoria, getLocalIp } from "./actions";
import {
  obtenerEscaneosPendientes,
  limpiarSesionEscaneoMovil,
  reportarResultadoEscaneo,
  buscarSolicitudesReconexion,
  responderReconexionMovil,
  SolicitudReconexionMovil,
} from "../escaner-movil/actions";
import PinAuthModal from "@/components/ui/PinAuthModal";
import HistorialAuditoriasView from "./HistorialAuditoriasView";

export type AuditoriaItem = {
  id_inventario: number | null;
  id_producto: number;
  id_variante?: number | null;
  is_variant: boolean;
  codigo_barras: string;
  nombre: string;
  categoria: string;
  stock_esperado: number;
  conteo_fisico: number;
  diferencia: number;
  ubicacion: string;
  highlight?: boolean;
};

export const AUDITORIA_BORRADOR_KEY = "sairtech_auditoria_borrador";
export const AUDITORIA_ESCANER_SESION_KEY = "sairtech_escaner_movil_sesion";

export interface EscanerMovilSesionSaved {
  sessionId: string;
  idTienda: number;
  updatedAt: string;
}

export interface AuditoriaBorrador {
  idTienda: number;
  idUbicacion: string;
  nombreUbicacion: string;
  items: AuditoriaItem[];
  updatedAt: string;
  contadosCount?: number;
  unidadesTotal?: number;
}

interface AuditoriaTabProps {
  activeStoreId: number | null;
  onAuditApplied?: () => void;
}

// Síntesis de sonido nativo para escaneo (Web Audio API)
const playBeep = (type: 'success' | 'warning' | 'error') => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (type === 'success') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime); // 880Hz A5 tono agudo agradable
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'warning') {
      // Doble pitido de advertencia para stock EXCEDIDO
      const playTone = (startTime: number, freq: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.2, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
        osc.start(startTime);
        osc.stop(startTime + duration);
      };
      playTone(ctx.currentTime, 660, 0.09);
      playTone(ctx.currentTime + 0.13, 660, 0.12);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(240, ctx.currentTime); // Tono grave de error
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    }
  } catch (e) {
    // Silencioso si el navegador bloquea AudioContext sin interacción
  }
};

export default function AuditoriaTab({ activeStoreId, onAuditApplied }: AuditoriaTabProps) {
  // Sub-Pestaña activa: Conteo vs Historial y Reversión (Ctrl+Z)
  const [activeSubTab, setActiveSubTab] = useState<'conteo' | 'historial'>('conteo');

  // Tiendas y Ubicaciones
  const [tiendas, setTiendas] = useState<any[]>([]);
  const [selectedTienda, setSelectedTienda] = useState<number | null>(activeStoreId || null);
  const [ubicaciones, setUbicaciones] = useState<any[]>([]);
  const [selectedUbicacion, setSelectedUbicacion] = useState<string>("");

  // Items de la auditoría
  const [items, setItems] = useState<AuditoriaItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastScannedId, setLastScannedId] = useState<string | null>(null);

  // Escaneo y Filtros
  const [scanInput, setScanInput] = useState<string>("");
  const [searchFilter, setSearchFilter] = useState<string>("");
  const [diffFilter, setDiffFilter] = useState<'all' | 'descuadres' | 'faltantes' | 'sobrantes'>('all');

  // Estados de retroalimentación
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);
  
  // Modales de confirmación y autorización
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  // Mapeo de resoluciones para productos no escaneados (Grupo B)
  // itemKey -> { action: 'perdida' | 'transferir', targetUbicacionId: number | '' }
  const [resolucionesGrupoB, setResolucionesGrupoB] = useState<{
    [key: string]: { action: 'perdida' | 'transferir'; targetUbicacionId: number | '' }
  }>({});

  // Auto-Guardado Local (Persistencia de Progreso en Tiempo Real)
  const [pendingDraft, setPendingDraft] = useState<AuditoriaBorrador | null>(null);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const isRestoringRef = useRef<boolean>(false);
  const isInitialMountRef = useRef<boolean>(true);

  // Escáner Móvil por QR (Puente SQL Server)
  const [mobileSessionId, setMobileSessionId] = useState<string>("");
  const [savedMobileSession, setSavedMobileSession] = useState<EscanerMovilSesionSaved | null>(null);
  const [solicitudReconexion, setSolicitudReconexion] = useState<SolicitudReconexionMovil | null>(null);
  const [procesandoReconexion, setProcesandoReconexion] = useState<boolean>(false);
  const [isMobileQrModalOpen, setIsMobileQrModalOpen] = useState<boolean>(false);
  const [mobileScanCount, setMobileScanCount] = useState<number>(0);
  const [lastMobileCode, setLastMobileCode] = useState<string>("");
  const [mobileBanner, setMobileBanner] = useState<{
    estado: 'OK' | 'EXCEDIDO' | 'NO_ENCONTRADO';
    codigo: string;
    mensaje: string;
    hora: string;
  } | null>(null);
  const [localLanIp, setLocalLanIp] = useState<string>("");
  const [useLanIpForQr, setUseLanIpForQr] = useState<boolean>(false);
  const [customQrOrigin, setCustomQrOrigin] = useState<string>("");
  const isPollingMobileRef = useRef<boolean>(false);
  const isPollingReconexionRef = useRef<boolean>(false);
  const lastAlertedPingIdRef = useRef<number | null>(null);
  const mobileBannerTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const scannerRef = useRef<HTMLInputElement>(null);
  const itemRowRefs = useRef<{ [key: string]: HTMLTableRowElement | null }>({});
  const itemsRef = useRef<AuditoriaItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // 0. Comprobar borrador en localStorage al montar el componente (On Mount)
  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const saved = localStorage.getItem(AUDITORIA_BORRADOR_KEY);
      if (saved) {
        const parsed: AuditoriaBorrador = JSON.parse(saved);
        if (
          parsed &&
          parsed.idTienda &&
          parsed.idUbicacion &&
          Array.isArray(parsed.items) &&
          parsed.items.length > 0 &&
          parsed.items.some((i: AuditoriaItem) => (i.conteo_fisico || 0) > 0)
        ) {
          // Validar que pertenezca a la tienda activa si ya está definida
          if (!activeStoreId || Number(parsed.idTienda) === Number(activeStoreId)) {
            const contadosCount = parsed.items.filter((i: AuditoriaItem) => (i.conteo_fisico || 0) > 0).length;
            const unidadesTotal = parsed.items.reduce((sum: number, i: AuditoriaItem) => sum + (Number(i.conteo_fisico) || 0), 0);
            setPendingDraft({
              ...parsed,
              contadosCount,
              unidadesTotal
            });
          }
        }
      }
    } catch (e) {
      console.warn("Error leyendo borrador de localStorage:", e);
    }
  }, [activeStoreId]);

  // 0.1 Comprobar sesión guardada de Escáner Móvil (< 12 horas) para la sucursal activa
  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentTiendaId = Number(selectedTienda || activeStoreId || 0);

    try {
      const raw = localStorage.getItem(AUDITORIA_ESCANER_SESION_KEY);
      if (!raw) {
        setSavedMobileSession(null);
        return;
      }

      const parsed: EscanerMovilSesionSaved = JSON.parse(raw);
      if (!parsed || !parsed.sessionId || !parsed.updatedAt) {
        setSavedMobileSession(null);
        return;
      }

      const ageMs = Date.now() - new Date(parsed.updatedAt).getTime();
      const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

      if (isNaN(ageMs) || ageMs > TWELVE_HOURS_MS) {
        localStorage.removeItem(AUDITORIA_ESCANER_SESION_KEY);
        setSavedMobileSession(null);
        return;
      }

      if (!currentTiendaId || Number(parsed.idTienda) === currentTiendaId) {
        setSavedMobileSession(parsed);
      } else {
        setSavedMobileSession(null);
      }
    } catch (e) {
      console.warn("Error leyendo sesión de escáner móvil en localStorage:", e);
    }
  }, [selectedTienda, activeStoreId, mobileSessionId]);

  // Auto-Guardado en localStorage en tiempo real cada vez que cambia el conteo físico o la ubicación
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    if (isRestoringRef.current) {
      return;
    }

    if (pendingDraft) {
      return;
    }

    if (typeof window === "undefined") return;
    if (!selectedTienda || !selectedUbicacion) return;

    const hasConteo = items.some((i) => (i.conteo_fisico || 0) > 0);
    if (!hasConteo) {
      // Si se reiniciaron todos los conteos a 0, limpiar el borrador correspondiente
      const existing = localStorage.getItem(AUDITORIA_BORRADOR_KEY);
      if (existing) {
        try {
          const parsed = JSON.parse(existing);
          if (parsed.idTienda === Number(selectedTienda) && String(parsed.idUbicacion) === String(selectedUbicacion)) {
            localStorage.removeItem(AUDITORIA_BORRADOR_KEY);
            setLastSavedTime(null);
          }
        } catch (e) {}
      }
      return;
    }

    const currentUbicacionObj = ubicaciones.find((u) => String(u.id_ubicacion) === String(selectedUbicacion));
    const nombreUbicacion = selectedUbicacion === "sin_ubicacion"
      ? "Productos Sin Ubicación Asignada"
      : currentUbicacionObj?.nombre_ubicacion || `Ubicación #${selectedUbicacion}`;

    const draftData: AuditoriaBorrador = {
      idTienda: Number(selectedTienda),
      idUbicacion: selectedUbicacion,
      nombreUbicacion,
      items,
      updatedAt: new Date().toISOString()
    };

    try {
      localStorage.setItem(AUDITORIA_BORRADOR_KEY, JSON.stringify(draftData));
      setLastSavedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch (e) {
      console.warn("Error guardando borrador en localStorage:", e);
    }
  }, [items, selectedUbicacion, selectedTienda, ubicaciones, pendingDraft]);

  const handleRetomarBorrador = () => {
    if (!pendingDraft) return;

    isRestoringRef.current = true;

    if (pendingDraft.idTienda && pendingDraft.idTienda !== selectedTienda) {
      setSelectedTienda(pendingDraft.idTienda);
    }
    setSelectedUbicacion(pendingDraft.idUbicacion);
    setItems(pendingDraft.items);

    const timeStr = pendingDraft.updatedAt 
      ? new Date(pendingDraft.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : null;
    if (timeStr) setLastSavedTime(timeStr);

    const ubicacionNombre = pendingDraft.nombreUbicacion || "Ubicación guardada";
    const contados = pendingDraft.contadosCount || pendingDraft.items.filter((i) => (i.conteo_fisico || 0) > 0).length;

    setPendingDraft(null);
    showToast(`Auditoría retomada: "${ubicacionNombre}" (${contados} artículos restaurados)`, "success");

    setTimeout(() => {
      isRestoringRef.current = false;
      scannerRef.current?.focus();
    }, 250);
  };

  const handleDescartarBorrador = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUDITORIA_BORRADOR_KEY);
    }
    setPendingDraft(null);
    setLastSavedTime(null);
    showToast("Borrador descartado. Iniciando auditoría desde cero.", "warning");

    if (selectedTienda && selectedUbicacion) {
      loadUbicacionProductos();
    }
  };

  const handleLocationChange = (newUbicacionId: string) => {
    if (newUbicacionId === selectedUbicacion) return;

    const hasProgress = items.some((i) => (i.conteo_fisico || 0) > 0);
    if (hasProgress) {
      const confirmChange = window.confirm(
        "Tienes conteos físicos registrados en la ubicación actual. Si cambias de ubicación, se descartará el borrador actual. ¿Deseas continuar?"
      );
      if (!confirmChange) return;

      if (typeof window !== "undefined") {
        localStorage.removeItem(AUDITORIA_BORRADOR_KEY);
      }
      setPendingDraft(null);
      setLastSavedTime(null);
    }

    setSelectedUbicacion(newUbicacionId);
  };

  const showToast = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // 1. Cargar tiendas disponibles
  useEffect(() => {
    getTiendas().then(res => {
      if (res.success && res.data) {
        setTiendas(res.data);
        if (!selectedTienda && res.data.length > 0) {
          setSelectedTienda(res.data[0].IdTienda);
        }
      }
    });
  }, []);

  // 2. Si cambia activeStoreId desde el contexto, sincronizar
  useEffect(() => {
    if (activeStoreId && selectedTienda !== activeStoreId) {
      setSelectedTienda(activeStoreId);
    }
  }, [activeStoreId]);

  // 3. Cargar ubicaciones de la tienda seleccionada
  useEffect(() => {
    if (!selectedTienda) {
      setUbicaciones([]);
      setSelectedUbicacion("");
      setItems([]);
      return;
    }

    getUbicaciones(selectedTienda).then(res => {
      if (res.success && res.data) {
        setUbicaciones(res.data);
        if (res.data.length > 0) {
          // Si hay un borrador guardado para esta tienda, seleccionamos su ubicación
          const saved = typeof window !== "undefined" ? localStorage.getItem(AUDITORIA_BORRADOR_KEY) : null;
          let draftUbicacion: string | null = null;
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (parsed.idTienda === selectedTienda && parsed.idUbicacion) {
                draftUbicacion = String(parsed.idUbicacion);
              }
            } catch (e) {}
          }

          if (draftUbicacion) {
            setSelectedUbicacion(draftUbicacion);
          } else {
            setSelectedUbicacion(String(res.data[0].id_ubicacion));
          }
        } else {
          setSelectedUbicacion("");
          setItems([]);
        }
      }
    });
  }, [selectedTienda]);

  // 4. Cargar productos en MODO CONTEO CIEGO (Estricto: Inician en 0)
  const loadUbicacionProductos = async () => {
    if (!selectedTienda || !selectedUbicacion) {
      setItems([]);
      return;
    }

    setLoading(true);
    const idUbicacionVal = selectedUbicacion === "sin_ubicacion" ? null : Number(selectedUbicacion);
    const res = await getProductosPorUbicacion(selectedTienda, idUbicacionVal);

    if (res.success && res.data) {
      // INICIALIZACIÓN ESTRICTA EN CONTEO CIEGO:
      // Conteo Físico = 0 para todos. La diferencia inicial es -StockEsperado (Faltante).
      const mapped: AuditoriaItem[] = res.data.map((p: any) => {
        const esperado = Number(p.stock_esperado || 0);
        return {
          id_inventario: p.id_inventario,
          id_producto: p.id_producto,
          id_variante: p.id_variante,
          is_variant: p.is_variant,
          codigo_barras: p.codigo_barras || "",
          nombre: p.nombre,
          categoria: p.categoria,
          stock_esperado: esperado,
          conteo_fisico: 0, // <-- MODO CONTEO CIEGO: Inicia en 0
          diferencia: 0 - esperado, // <-- Lo que no se cuente es Faltante
          ubicacion: p.ubicacion
        };
      });
      setItems(mapped);
    } else {
      showToast(res.error || "Error al cargar productos de la ubicación", "error");
      setItems([]);
    }
    setLoading(false);
    setTimeout(() => scannerRef.current?.focus(), 150);
  };

  useEffect(() => {
    if (selectedTienda && selectedUbicacion) {
      if (isRestoringRef.current) {
        return;
      }
      if (pendingDraft && String(pendingDraft.idUbicacion) === String(selectedUbicacion)) {
        return;
      }
      loadUbicacionProductos();
    }
  }, [selectedTienda, selectedUbicacion]);

  const triggerMobileFloatingBanner = (
    estado: 'OK' | 'EXCEDIDO' | 'NO_ENCONTRADO',
    codigo: string,
    mensaje: string
  ) => {
    const hora = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setMobileBanner({ estado, codigo, mensaje, hora });
    if (mobileBannerTimeoutRef.current) {
      clearTimeout(mobileBannerTimeoutRef.current);
    }
    mobileBannerTimeoutRef.current = setTimeout(() => {
      setMobileBanner(null);
    }, 5500);
  };

  // Motor unificado de procesamiento de códigos de barras (Pistola Láser y Escáner Móvil QR)
  const processBarcodeCode = (
    rawCode: string,
    source: 'laser' | 'mobile' = 'laser'
  ): { estado: 'OK' | 'EXCEDIDO' | 'NO_ENCONTRADO'; mensaje: string } | null => {
    const code = (rawCode || "").trim().toUpperCase();
    if (!code) return null;

    const currentItems = itemsRef.current;
    const index = currentItems.findIndex(
      item => item.codigo_barras && item.codigo_barras.trim().toUpperCase() === code
    );

    if (index !== -1) {
      const target = currentItems[index];
      const newConteo = target.conteo_fisico + 1;
      const newDiff = newConteo - target.stock_esperado;
      const isExcedido = newConteo > target.stock_esperado;

      if (isExcedido) {
        playBeep('warning');
      } else {
        playBeep('success');
      }

      const updated = [...currentItems];
      updated[index] = {
        ...target,
        conteo_fisico: newConteo,
        diferencia: newDiff
      };
      itemsRef.current = updated;
      setItems(updated);

      const itemKey = `${target.id_producto}-${target.id_variante || 'base'}`;
      setLastScannedId(itemKey);
      setTimeout(() => setLastScannedId(null), 1800);

      // Scroll suave hacia la fila
      if (itemRowRefs.current[itemKey]) {
        itemRowRefs.current[itemKey]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      const estado: 'OK' | 'EXCEDIDO' = isExcedido ? 'EXCEDIDO' : 'OK';
      const mensaje = isExcedido
        ? `¡EXCEDIDO! ${target.nombre} (${newConteo} / ${target.stock_esperado})`
        : `${target.nombre} (${newConteo} / ${target.stock_esperado})`;

      if (source === 'mobile') {
        setMobileScanCount(prev => prev + 1);
        setLastMobileCode(code);
        triggerMobileFloatingBanner(estado, code, mensaje);
      }

      showToast(
        `${source === 'mobile' ? '📱 ' : ''}${
          isExcedido
            ? `⚠️ ¡EXCEDIDO! "${target.nombre}" (${newConteo} / ${target.stock_esperado})`
            : `+1 a "${target.nombre}" (${newConteo} / ${target.stock_esperado})`
        }`,
        isExcedido ? "warning" : "success"
      );

      return { estado, mensaje };
    } else {
      playBeep('error');
      const estado = 'NO_ENCONTRADO' as const;
      const mensaje = "No pertenece a esta vitrina";

      if (source === 'mobile') {
        setLastMobileCode(code);
        triggerMobileFloatingBanner(estado, code, `No pertenece a esta vitrina (${code})`);
      }
      showToast(
        `${source === 'mobile' ? '📱 ' : ''}❌ El código "${code}" no pertenece a esta vitrina.`,
        "error"
      );

      return { estado, mensaje };
    }
  };

  // Manejador del Escaneo Rápido con Pistola Láser
  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim().toUpperCase();
    if (!code) return;

    processBarcodeCode(code, 'laser');

    setScanInput("");
    setTimeout(() => scannerRef.current?.focus(), 50);
  };

  // Iniciar o abrir sesión de Escáner Móvil por QR (genera nuevo QR si no hay sesión activa)
  const handleOpenMobileScanner = async (forceNew = false) => {
    if (!mobileSessionId || forceNew) {
      const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
      const newSession = `AUD-${randomPart}`;
      setMobileSessionId(newSession);
      setMobileScanCount(0);
      setLastMobileCode("");

      // Guardar sesión en localStorage (se conserva al recargar o salir del módulo)
      const sessionPayload: EscanerMovilSesionSaved = {
        sessionId: newSession,
        idTienda: Number(selectedTienda || activeStoreId || 1),
        updatedAt: new Date().toISOString(),
      };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(AUDITORIA_ESCANER_SESION_KEY, JSON.stringify(sessionPayload));
        } catch {}
      }
      setSavedMobileSession(sessionPayload);

      // Limpieza automática de registros con más de 24 horas en Escaneos_Moviles
      limpiarSesionEscaneoMovil().catch(() => {});

      try {
        const ip = await getLocalIp();
        if (ip && ip !== "localhost" && ip !== "127.0.0.1") {
          setLocalLanIp(ip);
        }
      } catch {}
    }
    setIsMobileQrModalOpen(true);
  };

  // Reconectar sesión guardada sin abrir el modal del QR
  const handleReconnectMobileScanner = () => {
    if (!savedMobileSession || !savedMobileSession.sessionId) return;

    const targetSession = savedMobileSession.sessionId;
    setMobileSessionId(targetSession);
    setIsMobileQrModalOpen(false);

    // Refrescar timestamp en localStorage
    const refreshedPayload: EscanerMovilSesionSaved = {
      ...savedMobileSession,
      idTienda: Number(selectedTienda || activeStoreId || savedMobileSession.idTienda || 1),
      updatedAt: new Date().toISOString(),
    };
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(AUDITORIA_ESCANER_SESION_KEY, JSON.stringify(refreshedPayload));
      } catch {}
    }
    setSavedMobileSession(refreshedPayload);

    showToast(`Escáner móvil reconectado: ${targetSession}`, "success");
    setTimeout(() => scannerRef.current?.focus(), 50);
  };

  // Desconectar sesión de Escáner Móvil (ÚNICO punto que borra la llave de localStorage)
  const handleDisconnectMobileScanner = async () => {
    const oldSession = mobileSessionId || savedMobileSession?.sessionId || "";
    setMobileSessionId("");
    setSavedMobileSession(null);
    setIsMobileQrModalOpen(false);
    setMobileScanCount(0);
    setLastMobileCode("");
    setMobileBanner(null);

    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(AUDITORIA_ESCANER_SESION_KEY);
      } catch {}
    }

    if (oldSession) {
      await limpiarSesionEscaneoMovil(oldSession);
    }
    showToast("Escáner móvil desconectado.", "warning");
    setTimeout(() => scannerRef.current?.focus(), 50);
  };

  // Polling ligero cada 2.5 segundos para detectar Solicitudes de Reconexión desde cualquier celular
  useEffect(() => {
    const interval = setInterval(async () => {
      if (isPollingReconexionRef.current || procesandoReconexion) return;
      isPollingReconexionRef.current = true;
      try {
        const res = await buscarSolicitudesReconexion();
        if (res.success && res.solicitud) {
          setSolicitudReconexion(res.solicitud);
          if (lastAlertedPingIdRef.current !== res.solicitud.id) {
            lastAlertedPingIdRef.current = res.solicitud.id;
            playBeep('warning');
          }
        } else {
          setSolicitudReconexion(null);
        }
      } catch {
        // Silencioso
      } finally {
        isPollingReconexionRef.current = false;
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [procesandoReconexion]);

  // Aceptar o Rechazar solicitud de reconexión entrante desde el celular
  const handleResponderReconexion = async (aceptar: boolean) => {
    if (!solicitudReconexion || procesandoReconexion) return;
    setProcesandoReconexion(true);
    const targetSolicitud = solicitudReconexion;

    try {
      await responderReconexionMovil(targetSolicitud.id, aceptar);

      if (aceptar) {
        const targetSession = targetSolicitud.session_id;
        setMobileSessionId(targetSession);
        setIsMobileQrModalOpen(false);

        const sessionPayload: EscanerMovilSesionSaved = {
          sessionId: targetSession,
          idTienda: Number(selectedTienda || activeStoreId || 1),
          updatedAt: new Date().toISOString(),
        };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(AUDITORIA_ESCANER_SESION_KEY, JSON.stringify(sessionPayload));
          } catch {}
        }
        setSavedMobileSession(sessionPayload);
        setSolicitudReconexion(null);

        playBeep('success');
        showToast(`Celular ${targetSession} conectado`, "success");
        setTimeout(() => scannerRef.current?.focus(), 50);
      } else {
        setSolicitudReconexion(null);
        showToast(`Solicitud de ${targetSolicitud.session_id} rechazada.`, "warning");
      }
    } finally {
      setProcesandoReconexion(false);
    }
  };

  // Polling limpio cada 1 segundo mientras la sesión móvil esté activa
  useEffect(() => {
    if (!mobileSessionId || activeSubTab !== 'conteo') return;

    const interval = setInterval(async () => {
      if (isPollingMobileRef.current) return;
      isPollingMobileRef.current = true;
      try {
        const res = await obtenerEscaneosPendientes(mobileSessionId);
        if (res.success && Array.isArray(res.pendientes) && res.pendientes.length > 0) {
          for (const item of res.pendientes) {
            const verdict = processBarcodeCode(item.codigo_barras, 'mobile');
            if (verdict) {
              await reportarResultadoEscaneo(item.id, verdict.estado, verdict.mensaje);
            }
          }
        }
      } catch (err) {
        console.warn("Error en polling de escáner móvil:", err);
      } finally {
        isPollingMobileRef.current = false;
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [mobileSessionId, activeSubTab]);

  // Modificar conteo manual por fila
  const handleUpdateConteo = (indexInItems: number, newConteo: number) => {
    const val = Math.max(0, isNaN(newConteo) ? 0 : newConteo);
    setItems(prev => {
      const copy = [...prev];
      const target = copy[indexInItems];
      copy[indexInItems] = {
        ...target,
        conteo_fisico: val,
        diferencia: val - target.stock_esperado
      };
      return copy;
    });
  };

  // Botón de Rescate: Autocompletar con Stock Esperado del Sistema
  const handleAutocompletarSistema = () => {
    if (window.confirm("¿Deseas autocompletar la tabla con el Stock Esperado del sistema? (Se anulará el conteo ciego)")) {
      setItems(prev => prev.map(i => ({
        ...i,
        conteo_fisico: i.stock_esperado,
        diferencia: 0
      })));
      showToast("Conteos autocompletados con el stock del sistema");
      setTimeout(() => scannerRef.current?.focus(), 50);
    }
  };

  // Reiniciar a Conteo Ciego (poner todo en 0)
  const handleResetToZero = () => {
    if (window.confirm("¿Deseas reiniciar todos los conteos físicos a 0 para comenzar nuevamente el conteo ciego?")) {
      setItems(prev => prev.map(i => ({
        ...i,
        conteo_fisico: 0,
        diferencia: 0 - i.stock_esperado
      })));
      if (typeof window !== "undefined") {
        localStorage.removeItem(AUDITORIA_BORRADOR_KEY);
      }
      setPendingDraft(null);
      setLastSavedTime(null);
      showToast("Conteos reiniciados a 0 (Modo Ciego)");
      setTimeout(() => scannerRef.current?.focus(), 50);
    }
  };

  // Cálculos de Resumen / KPIs
  const stats = useMemo(() => {
    const total = items.length;
    let coincidentes = 0;
    let sobrantes = 0;
    let faltantes = 0;
    let descuadres = 0;

    for (const item of items) {
      if (item.diferencia === 0) {
        coincidentes++;
      } else if (item.diferencia > 0) {
        sobrantes++;
        descuadres++;
      } else {
        faltantes++;
        descuadres++;
      }
    }

    return { total, coincidentes, sobrantes, faltantes, descuadres };
  }, [items]);

  // Filtrado de items para la tabla
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (diffFilter === 'descuadres' && item.diferencia === 0) return false;
      if (diffFilter === 'sobrantes' && item.diferencia <= 0) return false;
      if (diffFilter === 'faltantes' && item.diferencia >= 0) return false;

      if (searchFilter.trim()) {
        const query = searchFilter.toLowerCase().trim();
        const matchName = item.nombre.toLowerCase().includes(query);
        const matchCode = item.codigo_barras.toLowerCase().includes(query);
        const matchCat = item.categoria.toLowerCase().includes(query);
        return matchName || matchCode || matchCat;
      }

      return true;
    });
  }, [items, diffFilter, searchFilter]);

  // Nombre de la ubicación seleccionada
  const currentUbicacionName = useMemo(() => {
    if (selectedUbicacion === "sin_ubicacion") return "Sin Ubicación Asignada";
    const found = ubicaciones.find(u => String(u.id_ubicacion) === selectedUbicacion);
    return found ? found.nombre_ubicacion : "Ubicación";
  }, [selectedUbicacion, ubicaciones]);

  // Clasificación para el Modal de Confirmación y Resolución:
  // Grupo A: Ajustes de cantidad (fueron escaneados o contados > 0, pero difieren del sistema)
  const grupoA = useMemo(() => {
    return items.filter(i => i.conteo_fisico > 0 && i.diferencia !== 0);
  }, [items]);

  // Grupo B: Productos NO escaneados (Stock Esperado > 0 y Conteo Físico === 0)
  const grupoB = useMemo(() => {
    return items.filter(i => i.stock_esperado > 0 && i.conteo_fisico === 0);
  }, [items]);

  // Otras ubicaciones para transferir (excluyendo la actual)
  const otrasUbicaciones = useMemo(() => {
    return ubicaciones.filter(u => String(u.id_ubicacion) !== selectedUbicacion);
  }, [ubicaciones, selectedUbicacion]);

  // Abrir Modal de Confirmación
  const handleOpenConfirmModal = () => {
    // Inicializar el mapa de resoluciones para el Grupo B por defecto como "perdida"
    const initialResoluciones: { [key: string]: { action: 'perdida' | 'transferir'; targetUbicacionId: number | '' } } = {};
    for (const item of grupoB) {
      const key = `${item.id_producto}-${item.id_variante || 'base'}`;
      initialResoluciones[key] = { action: 'perdida', targetUbicacionId: '' };
    }
    setResolucionesGrupoB(initialResoluciones);
    setIsConfirmModalOpen(true);
  };

  // Validar y proceder a la autorización por PIN desde el modal de confirmación
  const handleProceedToPinAuth = () => {
    // Validar que si eligió "transferir", haya seleccionado una ubicación destino
    for (const item of grupoB) {
      const key = `${item.id_producto}-${item.id_variante || 'base'}`;
      const res = resolucionesGrupoB[key];
      if (res && res.action === 'transferir' && !res.targetUbicacionId) {
        alert(`Por favor selecciona la ubicación destino para "${item.nombre}" antes de continuar.`);
        return;
      }
    }

    setIsConfirmModalOpen(false);
    setIsPinModalOpen(true);
  };

  // Ejecución transaccional tras verificar PIN de Administrador o usuario con permiso
  const handleAuthSuccess = async (authUser: any) => {
    setIsPinModalOpen(false);

    let userPerms = authUser.permisos || {};
    if (typeof userPerms === 'string') {
      try { userPerms = JSON.parse(userPerms); } catch (e) {}
    }

    const tienePermiso = authUser.rol === 'Administrador' || 
                         Boolean(userPerms.autorizar_auditoria) || 
                         Boolean(userPerms.permiso_auditoria) ||
                         Boolean(authUser.permiso_auditoria);

    if (!tienePermiso) {
      showToast("Acción denegada: Se requiere rol de Administrador o permiso para autorizar auditorías.", "error");
      return;
    }

    // Preparar el array final de ajustes combinando Grupo A y Grupo B
    const ajustesFinales: any[] = [];

    // 1. Agregar Grupo A (Ajustes de cantidad ordinarios)
    for (const item of grupoA) {
      ajustesFinales.push({
        id_producto: item.id_producto,
        id_variante: item.id_variante,
        is_variant: item.is_variant,
        codigo_barras: item.codigo_barras,
        nombre: item.nombre,
        stock_esperado: item.stock_esperado,
        conteo_fisico: item.conteo_fisico,
        diferencia: item.diferencia
      });
    }

    // 2. Agregar Grupo B según la decisión del auditor
    for (const item of grupoB) {
      const key = `${item.id_producto}-${item.id_variante || 'base'}`;
      const decision = resolucionesGrupoB[key];

      if (decision && decision.action === 'transferir' && decision.targetUbicacionId) {
        const destUbicacionObj = ubicaciones.find(u => u.id_ubicacion === Number(decision.targetUbicacionId));
        ajustesFinales.push({
          id_producto: item.id_producto,
          id_variante: item.id_variante,
          is_variant: item.is_variant,
          codigo_barras: item.codigo_barras,
          nombre: item.nombre,
          stock_esperado: item.stock_esperado,
          conteo_fisico: item.stock_esperado, // Mantiene sus unidades
          diferencia: 0,
          transferir_a_id_ubicacion: Number(decision.targetUbicacionId),
          nombre_nueva_ubicacion: destUbicacionObj ? destUbicacionObj.nombre_ubicacion : `Ubicación #${decision.targetUbicacionId}`
        });
      } else {
        // Confirmar Pérdida / Merma (ajustar a 0)
        ajustesFinales.push({
          id_producto: item.id_producto,
          id_variante: item.id_variante,
          is_variant: item.is_variant,
          codigo_barras: item.codigo_barras,
          nombre: item.nombre,
          stock_esperado: item.stock_esperado,
          conteo_fisico: 0,
          diferencia: -item.stock_esperado
        });
      }
    }

    if (ajustesFinales.length === 0) {
      showToast("No hay ajustes para procesar.", "warning");
      return;
    }

    setIsApplying(true);
    const res = await aplicarAjusteAuditoria({
      tiendaId: Number(selectedTienda),
      idUbicacion: selectedUbicacion === "sin_ubicacion" ? null : Number(selectedUbicacion),
      nombreUbicacion: currentUbicacionName,
      usuarioId: authUser.id,
      ajustes: ajustesFinales
    });

    setIsApplying(false);

    if (res.success) {
      showToast(res.message || "Ajuste de inventario aplicado exitosamente.", "success");
      // Limpieza automática obligatoria del borrador al finalizar y guardar la auditoría
      if (typeof window !== "undefined") {
        localStorage.removeItem(AUDITORIA_BORRADOR_KEY);
      }
      setPendingDraft(null);
      setLastSavedTime(null);
      await loadUbicacionProductos();
      if (onAuditApplied) onAuditApplied();
    } else {
      showToast(res.error || "Ocurrió un error al aplicar el ajuste.", "error");
    }
  };

  return (
    <div className="space-y-6 mt-4">
      {/* Banner Flotante de Emparejamiento / Reconexión Solicitada desde el Celular */}
      {solicitudReconexion && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[90] max-w-lg w-[92vw] sm:w-auto bg-slate-900 text-white border-2 border-purple-400 rounded-2xl p-4 shadow-[0_0_40px_rgba(147,51,234,0.45)] animate-in slide-in-from-top-5 duration-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-600 text-white shadow-md shadow-purple-600/40 animate-bounce shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-300 block">
                Solicitud de Emparejamiento Móvil
              </span>
              <p className="text-sm font-black text-white">
                📱 Celular (<span className="font-mono text-emerald-400">{solicitudReconexion.session_id}</span>) solicita conectarse
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
            <button
              type="button"
              disabled={procesandoReconexion}
              onClick={() => handleResponderReconexion(true)}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              ✅ Aceptar
            </button>
            <button
              type="button"
              disabled={procesandoReconexion}
              onClick={() => handleResponderReconexion(false)}
              className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 font-bold text-xs flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              ✕ Rechazar
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div 
          className={`fixed top-4 right-4 z-[70] flex items-center gap-3 px-5 py-3 rounded-xl shadow-2xl text-white font-medium text-sm transition-all transform animate-in slide-in-from-top-4 ${
            toast.type === 'success' 
              ? 'bg-emerald-600 shadow-emerald-600/30' 
              : toast.type === 'warning'
              ? 'bg-amber-600 shadow-amber-600/30'
              : 'bg-rose-600 shadow-rose-600/30'
          }`}
        >
          {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 flex-shrink-0" />}
          {toast.type === 'warning' && <AlertTriangle className="w-5 h-5 flex-shrink-0" />}
          {toast.type === 'error' && <AlertTriangle className="w-5 h-5 flex-shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Banner Flotante de Escaneo Móvil Recibido en Vivo */}
      {mobileBanner && (
        <div
          className={`fixed top-18 right-4 z-[80] max-w-md w-full sm:w-auto min-w-[300px] rounded-2xl p-4 shadow-2xl border-2 transition-all animate-in slide-in-from-right-5 duration-200 flex items-center justify-between gap-3 ${
            mobileBanner.estado === 'OK'
              ? 'bg-emerald-600 text-white border-emerald-300 shadow-emerald-600/40'
              : mobileBanner.estado === 'EXCEDIDO'
              ? 'bg-amber-500 text-slate-950 border-amber-200 shadow-amber-500/40'
              : 'bg-rose-600 text-white border-rose-300 shadow-rose-600/40'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                mobileBanner.estado === 'EXCEDIDO'
                  ? 'bg-slate-950/15 text-slate-950'
                  : 'bg-white/20 text-white'
              }`}
            >
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider opacity-90">
                  📱 Celular ({mobileBanner.hora})
                </span>
                <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-black/20">
                  {mobileBanner.codigo}
                </span>
              </div>
              <p className="text-sm font-black truncate mt-0.5">
                {mobileBanner.estado === 'OK' && `✅ ${mobileBanner.mensaje}`}
                {mobileBanner.estado === 'EXCEDIDO' && `⚠️ ${mobileBanner.mensaje}`}
                {mobileBanner.estado === 'NO_ENCONTRADO' && `❌ ${mobileBanner.mensaje}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileBanner(null)}
            className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Selector de Sub-Pestaña: Conteo Activo vs Historial y Reversión (Ctrl+Z) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('conteo')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeSubTab === 'conteo'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 active:scale-95'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300 dark:border-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            Conteo y Auditoría Activa
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('historial')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeSubTab === 'historial'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 active:scale-95'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300 dark:border-slate-800'
            }`}
          >
            <History className="w-4 h-4" />
            Historial y Reversión (Ctrl+Z)
          </button>
        </div>

        {/* Tienda seleccionada */}
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <Store className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span>Tienda:</span>
          <span className="text-slate-900 dark:text-white font-bold">
            {tiendas.find(t => t.IdTienda === selectedTienda)?.Nombre || 'Tienda Principal'}
          </span>
        </div>
      </div>

      {activeSubTab === 'historial' ? (
        <HistorialAuditoriasView
          tiendaId={Number(selectedTienda)}
          tiendas={tiendas}
          onReverted={() => {
            if (selectedUbicacion) loadUbicacionProductos();
            if (onAuditApplied) onAuditApplied();
          }}
        />
      ) : (
        <>
          {/* Banner Prominente de Borrador en Pausa (Auto-Guardado Local) */}
          {pendingDraft && (
            <div className="bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-blue-500/10 border-2 border-amber-500/40 dark:border-amber-400/40 rounded-2xl p-5 shadow-lg animate-in slide-in-from-top-3 duration-300">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="p-3 bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl flex-shrink-0 mt-0.5">
                    <Sparkles className="w-6 h-6 animate-pulse" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        Borrador en Pausa Detectado
                      </span>
                      {pendingDraft.updatedAt && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                          Guardado: {new Date(pendingDraft.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ({new Date(pendingDraft.updatedAt).toLocaleDateString()})
                        </span>
                      )}
                    </div>
                    <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Tienes una auditoría en pausa para <span className="text-amber-600 dark:text-amber-400 font-black">"{pendingDraft.nombreUbicacion}"</span>
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      Se registraron <strong>{pendingDraft.contadosCount || 0} artículos con conteo físico</strong> ({pendingDraft.unidadesTotal || 0} unidades físicas escaneadas). ¿Deseas retomar el conteo o descartarlo?
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    onClick={handleDescartarBorrador}
                    className="px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                  >
                    <X className="w-4 h-4" />
                    Descartar
                  </button>

                  <button
                    type="button"
                    onClick={handleRetomarBorrador}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs sm:text-sm font-bold shadow-lg shadow-purple-600/30 transition-all cursor-pointer flex items-center gap-2 active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Retomar Auditoría
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 1. SELECCIÓN DE TIENDA Y UBICACIÓN */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 rounded-xl border border-purple-200 dark:border-purple-800/40">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Auditoría Física y Conteo Cíclico
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800 font-semibold">
                  Modo Ciego Estricto
                </span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Selecciona la vitrina o estante a auditar, escanea los productos físicos y ajusta discrepancias en el Kardex.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadUbicacionProductos}
              disabled={loading || !selectedUbicacion}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
              title="Recargar inventario de la ubicación"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Recargar
            </button>
            <button
              onClick={handleAutocompletarSistema}
              disabled={loading || items.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 dark:text-blue-300 dark:border-blue-800/50 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
              title="Autocompletar con el stock que espera el sistema (desactiva el modo ciego)"
            >
              <CheckSquare className="w-4 h-4" />
              Autocompletar con Sistema
            </button>
            <button
              onClick={handleResetToZero}
              disabled={loading || items.length === 0}
              className="flex items-center gap-2 px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 dark:bg-purple-950/40 dark:hover:bg-purple-900/40 dark:text-purple-300 dark:border-purple-800/50 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
              title="Reiniciar todos los conteos a 0 (Modo Ciego)"
            >
              <RotateCcw className="w-4 h-4" />
              Reiniciar a 0
            </button>
          </div>
        </div>

        {/* Controles de Selección */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Selector de Tienda */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-slate-500" />
              1. Seleccionar Tienda
            </label>
            <select
              value={selectedTienda || ""}
              onChange={(e) => setSelectedTienda(Number(e.target.value))}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all font-medium shadow-xs"
            >
              {tiendas.map((t) => (
                <option key={t.IdTienda} value={t.IdTienda}>
                  {t.Nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Selector de Ubicación */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              2. Ubicación / Vitrina / Estante
            </label>
            <select
              value={selectedUbicacion}
              onChange={(e) => handleLocationChange(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all font-medium shadow-xs"
            >
              <option value="">-- Seleccione una Ubicación --</option>
              {ubicaciones.map((ub) => (
                <option key={ub.id_ubicacion} value={String(ub.id_ubicacion)}>
                  📍 {ub.nombre_ubicacion}
                </option>
              ))}
              <option value="sin_ubicacion">⚠️ Productos Sin Ubicación Asignada</option>
            </select>
          </div>

          {/* Estado de la Ubicación */}
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-center">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Ubicación Activa:</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {currentUbicacionName}
            </span>
            <div className="flex items-center justify-between mt-1 flex-wrap gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {items.length} producto(s) asignados
              </span>
              {lastSavedTime && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full" title="Progreso guardado automáticamente en este navegador">
                  <Check className="w-3 h-3" /> Auto-guardado ({lastSavedTime})
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. ESCÁNER RÁPIDO CON PISTOLA LÁSER */}
      {selectedUbicacion && (
        <div className="bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60 rounded-2xl p-5 shadow-xs">
          <form onSubmit={handleScanSubmit} className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-purple-600 dark:text-purple-400">
                <ScanLine className="w-5 h-5 animate-pulse" />
              </div>
              <input
                ref={scannerRef}
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Pistola Láser Lista: Escanea el código de barras del producto físico aquí (+1 automático)..."
                className="w-full bg-white dark:bg-slate-950 border-2 border-purple-300 dark:border-purple-600/70 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 rounded-xl pl-12 pr-4 py-3 text-sm font-mono tracking-wider focus:outline-none focus:border-purple-600 focus:ring-4 focus:ring-purple-500/20 shadow-xs transition-all"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-sm transition-all shadow-md shadow-purple-600/25 flex items-center justify-center gap-2 whitespace-nowrap active:scale-95 cursor-pointer"
            >
              <Barcode className="w-4 h-4" />
              Registrar +1
            </button>

            {!mobileSessionId && savedMobileSession && (
              <button
                type="button"
                onClick={handleReconnectMobileScanner}
                className="px-4 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap active:scale-95 cursor-pointer border bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border-amber-500/40 shadow-xs"
                title={`Reconectar sesión móvil guardada (${savedMobileSession.sessionId}) sin volver a escanear el QR`}
              >
                <RefreshCw className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                🔄 Reconectar ({savedMobileSession.sessionId})
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOpenMobileScanner(false)}
              className={`px-5 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap active:scale-95 cursor-pointer border ${
                mobileSessionId
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500 shadow-md shadow-emerald-600/25"
                  : "bg-white hover:bg-purple-100 text-purple-700 border-purple-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-purple-300 dark:border-purple-700"
              }`}
              title="Vincular cámara del teléfono por Código QR para escanear códigos de barras"
            >
              <Smartphone className="w-4 h-4" />
              {mobileSessionId ? `📱 Celular Activo (${mobileSessionId})` : "📱 Vincular Celular"}
            </button>

            {mobileSessionId && (
              <button
                type="button"
                onClick={handleDisconnectMobileScanner}
                className="px-3.5 py-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer"
                title="Detener y desconectar escáner móvil"
              >
                <PowerOff className="w-4 h-4" />
                Detener
              </button>
            )}
          </form>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>Escáner activo en tiempo real. Cada lectura sumará +1 inmediatamente al conteo físico de la fila correspondiente.</span>
            </div>

            {mobileSessionId && (
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-full text-xs font-bold">
                <Wifi className="w-3.5 h-3.5 animate-pulse" />
                <span>Escáner móvil escuchando... ({mobileScanCount} lecturas)</span>
                {lastMobileCode && (
                  <span className="font-mono text-[11px] bg-emerald-500/20 px-1.5 py-0.5 rounded">
                    Último: {lastMobileCode}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. AVISO INFORMATIVO DE MODO CONTEO CIEGO */}
      {selectedUbicacion && items.length > 0 && (
        <div className="bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 rounded-2xl p-4 flex items-start sm:items-center gap-3.5 text-purple-900 dark:text-purple-200 shadow-xs">
          <div className="p-2 bg-purple-100 dark:bg-purple-900/50 rounded-xl text-purple-700 dark:text-purple-300 flex-shrink-0 mt-0.5 sm:mt-0">
            <EyeOff className="w-5 h-5" />
          </div>
          <div className="text-xs sm:text-sm leading-relaxed">
            <strong className="font-bold text-purple-950 dark:text-white">Modo de Conteo Ciego Activo: </strong>
            <span>
              Todos los conteos inician en 0. Debes escanear o contar cada producto manualmente. Lo que no registres físicamente se reportará como <strong className="text-rose-700 dark:text-rose-400">FALTANTE</strong> para prevenir omisiones accidentales.
            </span>
          </div>
        </div>
      )}

      {/* 4. TARJETAS DE RESUMEN Y KPIS */}
      {selectedUbicacion && items.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Productos */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5 shadow-xs">
            <div className="p-3 bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 rounded-xl">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Ítems</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">{stats.total}</p>
            </div>
          </div>

          {/* Coincidentes (Exactos) */}
          <div 
            onClick={() => setDiffFilter(diffFilter === 'all' ? 'all' : 'all')}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5 shadow-xs cursor-pointer hover:border-emerald-500/50 transition-all"
          >
            <div className="p-3 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 rounded-xl">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Exactos (Coinciden)</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.coincidentes}</p>
            </div>
          </div>

          {/* Sobrantes (+) */}
          <div 
            onClick={() => setDiffFilter(diffFilter === 'sobrantes' ? 'all' : 'sobrantes')}
            className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 flex items-center gap-3.5 shadow-xs cursor-pointer transition-all ${
              diffFilter === 'sobrantes' 
                ? 'border-emerald-500 ring-2 ring-emerald-500/20' 
                : 'border-slate-200 dark:border-slate-800 hover:border-emerald-500/40'
            }`}
          >
            <div className="p-3 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 rounded-xl">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Sobrantes (+)</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.sobrantes}</p>
            </div>
          </div>

          {/* Faltantes (-) */}
          <div 
            onClick={() => setDiffFilter(diffFilter === 'faltantes' ? 'all' : 'faltantes')}
            className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 flex items-center gap-3.5 shadow-xs cursor-pointer transition-all ${
              diffFilter === 'faltantes' 
                ? 'border-rose-500 ring-2 ring-rose-500/20' 
                : 'border-slate-200 dark:border-slate-800 hover:border-rose-500/40'
            }`}
          >
            <div className="p-3 bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 rounded-xl">
              <TrendingDown className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Faltantes (-)</p>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400">{stats.faltantes}</p>
            </div>
          </div>
        </div>
      )}

      {/* 5. TABLA DE CONTEO FÍSICO */}
      {selectedUbicacion && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {/* Barra de Filtros de la Tabla */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/40">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Buscar por código o producto..."
                className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all font-medium shadow-2xs"
              />
            </div>

            {/* Filtro por estado de diferencia */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              <button
                onClick={() => setDiffFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  diffFilter === 'all'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
                }`}
              >
                Todos ({items.length})
              </button>
              <button
                onClick={() => setDiffFilter('descuadres')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                  diffFilter === 'descuadres'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
                }`}
              >
                Solo Descuadres ({stats.descuadres})
              </button>
              <button
                onClick={() => setDiffFilter('faltantes')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  diffFilter === 'faltantes'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
                }`}
              >
                Faltantes ({stats.faltantes})
              </button>
              <button
                onClick={() => setDiffFilter('sobrantes')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  diffFilter === 'sobrantes'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
                }`}
              >
                Sobrantes ({stats.sobrantes})
              </button>
            </div>
          </div>

          {/* Tabla de Productos */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Código de Barras</th>
                  <th className="py-3 px-4">Producto / Variante</th>
                  <th className="py-3 px-4 text-center">Stock Esperado</th>
                  <th className="py-3 px-4 text-center">Conteo Físico</th>
                  <th className="py-3 px-4 text-center">Diferencia</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-8 h-8 animate-spin text-purple-600 dark:text-purple-400" />
                        <p className="text-sm font-medium">Cargando productos de la ubicación...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Package className="w-8 h-8 opacity-40 text-purple-500" />
                        <p className="text-sm font-medium">No se encontraron productos en esta ubicación o con el filtro seleccionado.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const originalIndex = items.findIndex(
                      i => i.id_producto === item.id_producto && i.id_variante === item.id_variante
                    );
                    const itemKey = `${item.id_producto}-${item.id_variante || 'base'}`;
                    const isHighlighted = lastScannedId === itemKey;

                    return (
                      <tr
                        key={itemKey}
                        ref={(el) => { itemRowRefs.current[itemKey] = el; }}
                        className={`transition-colors ${
                          isHighlighted 
                            ? 'bg-purple-100 dark:bg-purple-950/50 ring-2 ring-purple-500' 
                            : item.diferencia !== 0 
                            ? item.diferencia > 0 
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/15 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30' 
                              : 'bg-rose-50/40 dark:bg-rose-950/15 hover:bg-rose-50/70 dark:hover:bg-rose-950/30'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        {/* Código de Barras */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <Barcode className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded border border-slate-200 dark:border-slate-700">
                              {item.codigo_barras || 'SIN-CODIGO'}
                            </span>
                          </div>
                        </td>

                        {/* Nombre del Producto / Variante */}
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white text-sm">
                            {item.nombre}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                            <span className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded text-[10px] font-medium">
                              {item.categoria}
                            </span>
                            {item.is_variant && (
                              <span className="bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                                Variante
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Stock Esperado (Sistema) */}
                        <td className="py-3 px-4 text-center font-bold text-slate-600 dark:text-slate-300 text-base">
                          {item.stock_esperado}
                        </td>

                        {/* Conteo Físico (Input Interactivo) */}
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-1 shadow-2xs">
                            <button
                              type="button"
                              onClick={() => handleUpdateConteo(originalIndex, item.conteo_fisico - 1)}
                              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold flex items-center justify-center transition-colors active:scale-90 shadow-2xs cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={item.conteo_fisico}
                              onChange={(e) => handleUpdateConteo(originalIndex, parseInt(e.target.value) || 0)}
                              className="w-16 text-center bg-transparent font-black text-sm text-slate-900 dark:text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateConteo(originalIndex, item.conteo_fisico + 1)}
                              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-purple-700 dark:text-purple-400 font-bold flex items-center justify-center transition-colors active:scale-90 shadow-2xs cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </td>

                        {/* Diferencia */}
                        <td className="py-3 px-4 text-center">
                          {item.diferencia === 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50">
                              <Check className="w-3 h-3" /> Exacto (0)
                            </span>
                          ) : item.diferencia > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700">
                              <TrendingUp className="w-3.5 h-3.5" /> +{item.diferencia} Sobrante
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700">
                              <TrendingDown className="w-3.5 h-3.5" /> {item.diferencia} Faltante
                            </span>
                          )}
                        </td>

                        {/* Acción Individual */}
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleUpdateConteo(originalIndex, item.stock_esperado)}
                            disabled={item.diferencia === 0}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-30 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
                            title="Restaurar a stock esperado"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Barra Inferior de Acción */}
          <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="text-sm">
              {stats.descuadres === 0 ? (
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                  <span>Inventario Cuadrado: Todos los artículos coinciden exactamente con el sistema.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600" />
                  <span>
                    Se detectaron <strong>{stats.descuadres} descuadre(s)</strong> en esta ubicación ({stats.faltantes} faltantes, {stats.sobrantes} sobrantes).
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={handleOpenConfirmModal}
                disabled={stats.descuadres === 0 || isApplying}
                className={`w-full md:w-auto px-6 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md ${
                  stats.descuadres > 0
                    ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/25 active:scale-95 cursor-pointer'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                }`}
              >
                {isApplying ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Aplicando Ajustes en Kardex...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Aplicar Ajustes de Auditoría ({stats.descuadres})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL DE CONFIRMACIÓN Y RESOLUCIÓN DE AUDITORÍA (PASO FINAL PREVIO A PIN) */}
      {/* ========================================================================= */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl animate-in zoom-in-95">
            {/* Cabecera del Modal */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 rounded-xl border border-purple-200 dark:border-purple-800/40">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Confirmación y Resolución de Auditoría
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Ubicación: <strong>{currentUbicacionName}</strong> — Revisa los ajustes y decide el destino de productos no escaneados.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contenido Scrolleable */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
              {/* GRUPO A: AJUSTES DE CANTIDAD */}
              {grupoA.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold text-xs flex items-center justify-center">
                      A
                    </span>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                      Ajustes de Cantidad ({grupoA.length} productos escaneados con diferencia)
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Estos productos fueron contados físicamente pero la cantidad difiere de lo registrado en el sistema.
                  </p>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-bold uppercase">
                        <tr>
                          <th className="py-2.5 px-3">Producto</th>
                          <th className="py-2.5 px-3 text-center">Esperado</th>
                          <th className="py-2.5 px-3 text-center">Físico</th>
                          <th className="py-2.5 px-3 text-center">Diferencia</th>
                          <th className="py-2.5 px-3 text-right">Movimiento Kardex</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {grupoA.map((item) => (
                          <tr key={`${item.id_producto}-${item.id_variante || 'base'}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                              {item.nombre}
                            </td>
                            <td className="py-2 px-3 text-center text-slate-600 dark:text-slate-300 font-medium">
                              {item.stock_esperado}
                            </td>
                            <td className="py-2 px-3 text-center font-black text-slate-900 dark:text-white">
                              {item.conteo_fisico}
                            </td>
                            <td className="py-2 px-3 text-center font-extrabold">
                              <span className={item.diferencia > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>
                                {item.diferencia > 0 ? `+${item.diferencia}` : item.diferencia}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right">
                              <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.diferencia > 0 
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700' 
                                  : 'bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700'
                              }`}>
                                {item.diferencia > 0 ? "ENTRADA POR AUDITORÍA" : "SALIDA POR AJUSTE"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* GRUPO B: PRODUCTOS NO ESCANEADOS (FALTANTES TOTALES) */}
              {grupoB.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <span className="w-6 h-6 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-bold text-xs flex items-center justify-center">
                      B
                    </span>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                      Productos No Escaneados / Faltantes Totales ({grupoB.length})
                    </h4>
                  </div>

                  {/* Banner de Advertencia */}
                  <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3.5 flex items-start gap-3 text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <p className="font-bold text-amber-950 dark:text-amber-300 mb-0.5">Atención requerida:</p>
                      <p>
                        Por favor verifica si estos productos se perdieron (Merma) o si fueron movidos a otra ubicación por error.
                      </p>
                    </div>
                  </div>

                  {/* Lista Interactiva de Resolución */}
                  <div className="space-y-2.5">
                    {grupoB.map((item) => {
                      const key = `${item.id_producto}-${item.id_variante || 'base'}`;
                      const currentDecision = resolucionesGrupoB[key] || { action: 'perdida', targetUbicacionId: '' };

                      return (
                        <div
                          key={key}
                          className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:border-purple-500/50 transition-colors"
                        >
                          {/* Info del Producto */}
                          <div className="flex-1">
                            <div className="font-bold text-sm text-slate-900 dark:text-white">
                              {item.nombre}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2 mt-0.5 font-medium">
                              <span>Código: <strong className="font-mono text-slate-800 dark:text-slate-200">{item.codigo_barras || 'N/A'}</strong></span>
                              <span>•</span>
                              <span>Stock esperado: <strong className="text-rose-600 dark:text-rose-400 font-bold">{item.stock_esperado} unidad(es)</strong></span>
                            </div>
                          </div>

                          {/* Opciones de Resolución */}
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            {/* Selector de Acción */}
                            <div className="flex rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 shadow-2xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setResolucionesGrupoB(prev => ({
                                    ...prev,
                                    [key]: { action: 'perdida', targetUbicacionId: '' }
                                  }));
                                }}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                                  currentDecision.action === 'perdida'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400'
                                }`}
                              >
                                <AlertOctagon className="w-3.5 h-3.5" />
                                Confirmar Pérdida (Ajustar a 0)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResolucionesGrupoB(prev => ({
                                    ...prev,
                                    [key]: { 
                                      action: 'transferir', 
                                      targetUbicacionId: prev[key]?.targetUbicacionId || (otrasUbicaciones[0]?.id_ubicacion || '') 
                                    }
                                  }));
                                }}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                                  currentDecision.action === 'transferir'
                                    ? 'bg-purple-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-400'
                                }`}
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                Transferir Ubicación
                              </button>
                            </div>

                            {/* Dropdown de Destino si seleccionó Transferir */}
                            {currentDecision.action === 'transferir' && (
                              <div className="animate-in fade-in slide-in-from-left-2">
                                <select
                                  value={currentDecision.targetUbicacionId}
                                  onChange={(e) => {
                                    const val = e.target.value ? Number(e.target.value) : '';
                                    setResolucionesGrupoB(prev => ({
                                      ...prev,
                                      [key]: { ...prev[key], targetUbicacionId: val }
                                    }));
                                  }}
                                  className="w-full sm:w-48 bg-white dark:bg-slate-900 border border-purple-400 text-slate-900 dark:text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                                >
                                  <option value="">-- Destino --</option>
                                  {otrasUbicaciones.map((ub) => (
                                    <option key={ub.id_ubicacion} value={ub.id_ubicacion}>
                                      📍 {ub.nombre_ubicacion}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer del Modal */}
            <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Al continuar, se solicitará el PIN para autorizar e impactar el Kardex.
              </p>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Volver a Contar
                </button>
                <button
                  type="button"
                  onClick={handleProceedToPinAuth}
                  className="w-full sm:w-auto px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-purple-600/30 flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Autorizar y Aplicar con PIN
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </>
    )}

      {/* ========================================================================= */}
      {/* 7. MODAL DE AUTORIZACIÓN POR PIN */}
      {/* ========================================================================= */}
      {isPinModalOpen && (
        <PinAuthModal
          title="Autorizar Ajustes de Auditoría"
          description="Ingrese su PIN de Administrador o usuario autorizado para confirmar los ajustes de stock y registrar los movimientos correspondientes en el Kardex."
          requiredPermission="autorizar_auditoria"
          onSuccess={handleAuthSuccess}
          onCancel={() => setIsPinModalOpen(false)}
        />
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL DE VINCULACIÓN DE ESCÁNER MÓVIL POR QR */}
      {/* ========================================================================= */}
      {isMobileQrModalOpen && mobileSessionId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-purple-600/10 to-emerald-600/10">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-600 text-white rounded-xl shadow-md shadow-purple-600/30">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Vincular Celular como Escáner
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sesión activa: <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{mobileSessionId}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileQrModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Cerrar ventana (el escáner seguirá escuchando en segundo plano)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center space-y-4">
              {(() => {
                const isLocalhost =
                  typeof window !== "undefined" &&
                  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

                const cleanCustom = customQrOrigin.trim().replace(/\/+$/, "");
                const origin =
                  typeof window !== "undefined"
                    ? isLocalhost && cleanCustom
                      ? cleanCustom
                      : useLanIpForQr && localLanIp
                      ? `${window.location.protocol}//${localLanIp}${window.location.port ? `:${window.location.port}` : ""}`
                      : window.location.origin
                    : "";
                const targetUrl = `${origin}/escaner-movil?s=${mobileSessionId}`;

                return (
                  <>
                    <div className="p-4 bg-white rounded-2xl border-2 border-purple-200 shadow-lg">
                      <QRCodeSVG
                        value={targetUrl}
                        size={210}
                        level="M"
                        includeMargin={true}
                      />
                    </div>

                    {isLocalhost && (
                      <div className="w-full text-left space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                          URL Base del Túnel HTTPS (Cloudflare / LAN):
                        </label>
                        <input
                          type="text"
                          value={customQrOrigin}
                          onChange={(e) => setCustomQrOrigin(e.target.value)}
                          placeholder="https://tu-tunel.trycloudflare.com"
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-purple-300 dark:border-purple-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    )}

                    <div className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-400 break-all">
                      {targetUrl}
                    </div>
                  </>
                );
              })()}

              {/* Indicador Visual de Escucha en Vivo */}
              <div className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-left">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                  </span>
                  <div>
                    <p className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                      Escáner móvil escuchando...
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sincronización automática cada 1s
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Recibidos
                  </span>
                  <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {mobileScanCount}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Escanea este código QR con la cámara de tu teléfono. Puedes <strong>minimizar esta ventana</strong> y empezar a pistolear productos desde el celular mientras ves la tabla en vivo.
              </p>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDisconnectMobileScanner}
                className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <PowerOff className="w-4 h-4" />
                Desconectar / Detener
              </button>

              <button
                type="button"
                onClick={() => setIsMobileQrModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-600/25 transition-all cursor-pointer"
              >
                Seguir Escaneando en Tabla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
