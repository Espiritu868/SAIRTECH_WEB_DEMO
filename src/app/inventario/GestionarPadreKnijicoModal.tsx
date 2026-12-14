"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { 
  X, 
  Crown, 
  Layers, 
  Search, 
  Check, 
  ArrowRight, 
  Plus, 
  GitMerge, 
  Sparkles, 
  AlertTriangle, 
  CheckCircle2 
} from "lucide-react";
import { 
  getModelosMaestrosSimple, 
  asignarModeloBaseAPantalla, 
  convertirEnNuevoPadre, 
  fusionarModelosPadresKnijico,
  fusionarMultiplesPadresKnijico
} from "./modelos-knijico-actions";
import { deducirMarcaYCalidad } from "./knijico-utils";

interface GestionarPadreKnijicoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  // Modo reasignar pantalla específica
  pantalla?: {
    id_pantalla: number;
    modelo_equipo: string;
    id_lote?: number;
    lote_nombre?: string;
    numero_caja?: number;
    id_modelo_base?: number | null;
    modelo_base_nombre?: string | null;
  } | null;
  // Modo fusión de dos padres
  modoInicial?: "reasignar" | "fusionar";
  idPadreInicial?: number | null;
}

/**
 * Selector con autocompletado y búsqueda manual por nombre, código o ID
 */
function SearchablePadreSelector({
  label,
  accentColor = "emerald",
  icon: Icon,
  selectedId,
  onSelect,
  modelos,
  excludeId,
  placeholder = "Buscar por nombre, código o ID..."
}: {
  label: string;
  accentColor: "emerald" | "rose";
  icon: any;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  modelos: any[];
  excludeId?: number | null;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(!selectedId);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedModel = useMemo(() => {
    return modelos.find(m => m.id_modelo_base === selectedId) || null;
  }, [modelos, selectedId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modelos
      .filter(m => !excludeId || m.id_modelo_base !== excludeId)
      .filter(m => {
        if (!q) return true;
        const matchName = m.nombre_oficial.toLowerCase().includes(q);
        const matchId = m.id_modelo_base.toString() === q || 
                        `#${m.id_modelo_base}`.includes(q) || 
                        `id:${m.id_modelo_base}`.toLowerCase().includes(q);
        const matchMarca = m.marca && m.marca.toLowerCase().includes(q);
        const matchCalidad = m.calidad && m.calidad.toLowerCase().includes(q);
        return matchName || matchId || matchMarca || matchCalidad;
      });
  }, [modelos, query, excludeId]);

  const isEmerald = accentColor === "emerald";

  // Si ya hay un modelo seleccionado y no estamos en modo búsqueda
  if (selectedModel && !isSearching) {
    return (
      <div className={`p-4 rounded-2xl border transition-all ${
        isEmerald 
          ? "bg-emerald-500/5 border-emerald-500/30" 
          : "bg-rose-500/5 border-rose-500/30"
      }`}>
        <div className="flex items-center justify-between mb-2">
          <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
            isEmerald ? "text-emerald-400" : "text-rose-400"
          }`}>
            <Icon size={14} />
            {label}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsSearching(true);
              setQuery("");
            }}
            className={`text-xs font-bold hover:underline transition-colors ${
              isEmerald ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            Cambiar
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900/90 border border-[var(--surface-border)] rounded-xl p-3 flex items-start justify-between gap-3 shadow-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded font-bold bg-slate-800 text-slate-300">
                ID #{selectedModel.id_modelo_base}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                {selectedModel.marca}
              </span>
              <span className="text-[10px] font-medium text-slate-400">
                {selectedModel.calidad}
              </span>
            </div>
            <p className="font-black text-xs text-foreground mt-1.5 leading-snug break-words">
              {selectedModel.nombre_oficial}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setIsSearching(true);
              setQuery("");
            }}
            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors shrink-0"
            title="Quitar selección"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    );
  }

  // Modo de Búsqueda Manual
  return (
    <div ref={containerRef} className={`p-4 rounded-2xl border transition-all ${
      isEmerald 
        ? "bg-slate-50 dark:bg-black/30 border-emerald-500/30" 
        : "bg-slate-50 dark:bg-black/30 border-rose-500/30"
    }`}>
      <div className="flex items-center justify-between mb-2">
        <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
          isEmerald ? "text-emerald-400" : "text-rose-400"
        }`}>
          <Icon size={14} />
          {label}
        </span>
        {selectedModel && (
          <button
            type="button"
            onClick={() => setIsSearching(false)}
            className="text-xs font-bold text-slate-400 hover:text-white transition-colors"
          >
            Mantener actual
          </button>
        )}
      </div>

      {/* Input de Búsqueda Manual */}
      <div className="relative mb-2">
        <Search className="absolute left-3 top-2.5 text-foreground-muted" size={15} />
        <input
          type="text"
          autoFocus={isSearching}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={placeholder}
          className={`w-full bg-white dark:bg-slate-900 border border-[var(--surface-border)] rounded-xl pl-9 pr-8 py-2 text-xs font-medium text-foreground focus:outline-none transition-all ${
            isEmerald 
              ? "focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30" 
              : "focus:border-rose-500 focus:ring-1 focus:ring-rose-500/30"
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Lista scrolleable de opciones coincidentes */}
      <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-[var(--surface-border)] p-1.5 bg-white dark:bg-slate-900/60 shadow-inner">
        {filtered.length === 0 ? (
          <div className="p-4 text-center text-xs text-foreground-muted">
            No se encontró ningún modelo con &quot;{query}&quot;.
          </div>
        ) : (
          filtered.slice(0, 60).map(m => {
            const isSelected = selectedId === m.id_modelo_base;
            return (
              <button
                key={m.id_modelo_base}
                type="button"
                onClick={() => {
                  onSelect(m.id_modelo_base);
                  setIsSearching(false);
                }}
                className={`w-full text-left p-2.5 rounded-lg flex items-center justify-between text-xs transition-all ${
                  isSelected
                    ? isEmerald
                      ? "bg-emerald-500/20 text-emerald-300 font-bold"
                      : "bg-rose-500/20 text-rose-300 font-bold"
                    : "hover:bg-slate-100 dark:hover:bg-slate-800 text-foreground"
                }`}
              >
                <div className="flex-1 min-w-0 pr-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[10px] text-slate-400">ID #{m.id_modelo_base}</span>
                    <span className="font-bold truncate">{m.nombre_oficial}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-foreground-muted">
                    <span className="text-blue-400 font-semibold">{m.marca}</span>
                    <span>•</span>
                    <span>{m.calidad}</span>
                  </div>
                </div>
                {isSelected && (
                  <Check size={15} className={isEmerald ? "text-emerald-400 shrink-0" : "text-rose-400 shrink-0"} />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function GestionarPadreKnijicoModal({
  isOpen,
  onClose,
  onSuccess,
  pantalla,
  modoInicial = "reasignar",
  idPadreInicial = null
}: GestionarPadreKnijicoModalProps) {
  const [activeTab, setActiveTab] = useState<"reasignar" | "fusionar">(
    pantalla ? "reasignar" : (modoInicial || "fusionar")
  );

  const [modelos, setModelos] = useState<any[]>([]);
  const [loadingModelos, setLoadingModelos] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPadreId, setSelectedPadreId] = useState<number | null>(
    pantalla?.id_modelo_base || null
  );

  // Estado para creación de nuevo padre
  const [mostrarCrearNuevo, setMostrarCrearNuevo] = useState(false);
  const [nuevoNombrePadre, setNuevoNombrePadre] = useState("");
  const [nuevaMarcaPadre, setNuevaMarcaPadre] = useState("Otras");
  const [nuevaCalidadPadre, setNuevaCalidadPadre] = useState("Estándar");

  // Estado para fusión (Merge Múltiple)
  const [mergeDestinoId, setMergeDestinoId] = useState<number | null>(idPadreInicial || null);
  const [mergeOrigenIds, setMergeOrigenIds] = useState<number[]>([]);
  const [busquedaOrigen, setBusquedaOrigen] = useState("");

  // Estados de carga y feedback
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (isOpen) {
      cargarModelos();
      if (pantalla) {
        setActiveTab("reasignar");
        setSelectedPadreId(pantalla.id_modelo_base || null);
        const { marca, calidad } = deducirMarcaYCalidad(pantalla.modelo_equipo);
        setNuevoNombrePadre(pantalla.modelo_equipo.toUpperCase().trim());
        setNuevaMarcaPadre(marca);
        setNuevaCalidadPadre(calidad);
      } else {
        setActiveTab("fusionar");
        if (idPadreInicial) setMergeDestinoId(idPadreInicial);
      }
      setMostrarCrearNuevo(false);
      setErrorMsg("");
      setSuccessMsg("");
    }
  }, [isOpen, pantalla, idPadreInicial]);

  const cargarModelos = async () => {
    setLoadingModelos(true);
    const res = await getModelosMaestrosSimple();
    if (res.success && res.data) {
      setModelos(res.data);
    }
    setLoadingModelos(false);
  };

  const filteredModelos = useMemo(() => {
    if (!searchTerm.trim()) return modelos;
    const term = searchTerm.toLowerCase();
    return modelos.filter(m => 
      m.nombre_oficial.toLowerCase().includes(term) ||
      (m.marca && m.marca.toLowerCase().includes(term)) ||
      (m.calidad && m.calidad.toLowerCase().includes(term))
    );
  }, [modelos, searchTerm]);

  // Manejador para reasignar padre existente
  const handleReasignar = async () => {
    if (!pantalla || !selectedPadreId) {
      setErrorMsg("Por favor selecciona un Modelo Padre.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await asignarModeloBaseAPantalla(pantalla.id_pantalla, selectedPadreId);
      if (res.success) {
        setSuccessMsg("¡Modelo Padre reasignado con éxito!");
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 800);
      } else {
        setErrorMsg(res.error || "Ocurrió un error al asignar.");
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Error al reasignar.");
    } finally {
      setSubmitting(false);
    }
  };

  // Manejador para crear y asignar nuevo padre
  const handleCrearNuevoPadre = async () => {
    if (!pantalla || !nuevoNombrePadre.trim()) {
      setErrorMsg("Ingrese el nombre del nuevo producto padre.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await convertirEnNuevoPadre(
        pantalla.id_pantalla, 
        nuevoNombrePadre, 
        nuevaMarcaPadre, 
        nuevaCalidadPadre
      );
      if (res.success) {
        setSuccessMsg("¡Nuevo Producto Padre creado y vinculado con éxito!");
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 900);
      } else {
        setErrorMsg(res.error || "Error al crear nuevo modelo padre.");
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Error al crear modelo.");
    } finally {
      setSubmitting(false);
    }
  };

  // Detección automática de modelos similares al destino para sugerir absorción masiva
  const sugerenciasSimilares = useMemo(() => {
    if (!mergeDestinoId) return [];
    const destino = modelos.find(m => m.id_modelo_base === mergeDestinoId);
    if (!destino) return [];

    const stopWords = new Set(["LCD", "KNIJICO", "PANTALLA", "PARA", "CON", "DEL", "LOS", "LAS", "SIN", "DE", "Y"]);
    const rawTokens = destino.nombre_oficial
      .toUpperCase()
      .split(/[\s\/\-_+]+/)
      .filter((w: string) => w.length >= 3 && !stopWords.has(w));

    if (rawTokens.length === 0) return [];

    return modelos.filter(m => {
      if (m.id_modelo_base === mergeDestinoId) return false;
      const target = m.nombre_oficial.toUpperCase();
      return rawTokens.some((token: string) => target.includes(token));
    });
  }, [mergeDestinoId, modelos]);

  const toggleOrigenId = (id: number) => {
    setMergeOrigenIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectAllSugerencias = () => {
    const ids = sugerenciasSimilares.map(s => s.id_modelo_base);
    setMergeOrigenIds(prev => Array.from(new Set([...prev, ...ids])));
  };

  const deselectAllSugerencias = () => {
    const idsSet = new Set(sugerenciasSimilares.map(s => s.id_modelo_base));
    setMergeOrigenIds(prev => prev.filter(id => !idsSet.has(id)));
  };

  // Manejador para fusionar múltiples padres
  const handleFusionar = async () => {
    if (!mergeDestinoId || mergeOrigenIds.length === 0) {
      setErrorMsg("Debes seleccionar el modelo principal y al menos un modelo a absorber.");
      return;
    }

    const destino = modelos.find(m => m.id_modelo_base === mergeDestinoId);
    const cantidad = mergeOrigenIds.length;

    const confirmMsg = cantidad === 1
      ? `¿Estás seguro de fusionar?\n\nEl modelo secundario seleccionado será absorbido por "${destino?.nombre_oficial}". Todas las pantallas hijas pasarán al modelo principal.`
      : `¿Estás seguro de fusionar ${cantidad} modelos a la vez?\n\nLos ${cantidad} modelos seleccionados serán absorbidos por "${destino?.nombre_oficial}". Todas sus pantallas pasarán al modelo principal y los modelos secundarios serán desactivados.`;

    if (!confirm(confirmMsg)) {
      return;
    }

    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fusionarMultiplesPadresKnijico(mergeDestinoId, mergeOrigenIds);
      if (res.success) {
        setSuccessMsg(res.mensaje || "¡Modelos fusionados con éxito!");
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 1200);
      } else {
        setErrorMsg(res.error || "Error al fusionar modelos.");
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Error al fusionar.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-background border border-[var(--surface-border)] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
        
        {/* HEADER */}
        <div className="p-6 border-b border-[var(--surface-border)] bg-gradient-to-r from-orange-500/10 via-amber-500/5 to-transparent flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/20 text-orange-400 flex items-center justify-center border border-orange-500/30">
              <Crown size={26} />
            </div>
            <div>
              <h3 className="text-xl font-black text-foreground flex items-center gap-2">
                Jerarquía Padre e Hijos
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
                  Knijico
                </span>
              </h3>
              <p className="text-xs text-foreground-muted mt-0.5">
                Organiza y consolida categorías de pantallas físicas en modelos maestros
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-foreground-muted hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* SUBTABS */}
        <div className="flex border-b border-[var(--surface-border)] px-6 pt-3 bg-slate-50/50 dark:bg-black/20 gap-2">
          {pantalla && (
            <button
              onClick={() => setActiveTab("reasignar")}
              className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
                activeTab === "reasignar"
                  ? "border-orange-500 text-orange-500"
                  : "border-transparent text-foreground-muted hover:text-foreground"
              }`}
            >
              <Crown size={16} /> Reasignar Padre a Pantalla
            </button>
          )}
          <button
            onClick={() => setActiveTab("fusionar")}
            className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === "fusionar"
                ? "border-orange-500 text-orange-500"
                : "border-transparent text-foreground-muted hover:text-foreground"
            }`}
          >
            <GitMerge size={16} /> Fusionar Dos Padres (Merge)
          </button>
        </div>

        {/* FEEDBACK MESSAGES */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mx-6 mt-4 p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* BODY */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">

          {/* TAB 1: REASIGNAR PADRE A PANTALLA */}
          {activeTab === "reasignar" && pantalla && (
            <>
              {/* Tarjeta de Pantalla Hija Seleccionada */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/40 border border-[var(--surface-border)]">
                <p className="text-[11px] font-bold text-foreground-muted uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Layers size={13} className="text-orange-400" /> Pantalla Hija Seleccionada (En Lote/Caja):
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-sm text-foreground">
                      {pantalla.modelo_equipo}
                    </h4>
                    <p className="text-xs text-foreground-muted mt-0.5">
                      ID #{pantalla.id_pantalla} • Lote: <span className="text-orange-400 font-bold">{pantalla.lote_nombre || pantalla.id_lote || "Sin Lote"}</span> • Caja #{pantalla.numero_caja || 1}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-[10px] text-foreground-muted block font-semibold">Padre Actual:</span>
                    <span className={`text-xs font-black inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${
                      pantalla.modelo_base_nombre 
                        ? "bg-orange-500/15 text-orange-400 border border-orange-500/30"
                        : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                    }`}>
                      <Crown size={12} />
                      {pantalla.modelo_base_nombre || "Sin Padre Asignado"}
                    </span>
                  </div>
                </div>
              </div>

              {!mostrarCrearNuevo ? (
                <>
                  {/* Selector y Buscador de Padres Existentes */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <Crown size={14} className="text-orange-400" />
                        Selecciona el Producto Padre Maestro:
                      </label>
                      <button
                        type="button"
                        onClick={() => setMostrarCrearNuevo(true)}
                        className="text-xs font-bold text-orange-500 hover:text-orange-400 flex items-center gap-1 transition-colors"
                      >
                        <Plus size={14} /> Crear Nuevo Padre
                      </button>
                    </div>

                    <div className="relative mb-3">
                      <Search className="absolute left-3.5 top-3 text-foreground-muted" size={16} />
                      <input 
                        type="text"
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        placeholder="Buscar modelo oficial (ej: A21S, IPHONE 11 OLED)..."
                        className="w-full bg-slate-50 dark:bg-black/40 border border-[var(--surface-border)] rounded-xl pl-10 pr-4 py-2.5 text-xs text-foreground focus:outline-none focus:border-orange-500 shadow-inner"
                      />
                    </div>

                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1 rounded-xl border border-[var(--surface-border)] p-2 bg-slate-50/50 dark:bg-black/20">
                      {loadingModelos ? (
                        <div className="p-8 text-center text-xs text-foreground-muted">Cargando catálogo maestro...</div>
                      ) : filteredModelos.length === 0 ? (
                        <div className="p-8 text-center text-xs text-foreground-muted">
                          No se encontraron modelos maestros con &quot;{searchTerm}&quot;.
                          <button
                            type="button"
                            onClick={() => setMostrarCrearNuevo(true)}
                            className="block mx-auto mt-2 text-orange-500 font-bold hover:underline"
                          >
                            Crear como nuevo modelo padre
                          </button>
                        </div>
                      ) : (
                        filteredModelos.map(m => {
                          const isSelected = selectedPadreId === m.id_modelo_base;
                          return (
                            <label
                              key={m.id_modelo_base}
                              className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                                isSelected
                                  ? "bg-orange-500/10 border-orange-500 ring-1 ring-orange-500/30 text-foreground"
                                  : "bg-white dark:bg-slate-900/60 border-[var(--surface-border)] hover:border-orange-500/40 text-foreground"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <input 
                                  type="radio"
                                  name="selectedPadre"
                                  checked={isSelected}
                                  onChange={() => setSelectedPadreId(m.id_modelo_base)}
                                  className="accent-orange-500"
                                />
                                <div>
                                  <p className="font-bold text-xs">{m.nombre_oficial}</p>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-400">
                                      {m.marca}
                                    </span>
                                    <span className="text-[10px] font-medium text-foreground-muted">
                                      Calidad: {m.calidad}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              {isSelected && (
                                <div className="text-orange-500 flex items-center gap-1 font-bold text-xs">
                                  <Check size={16} />
                                  Seleccionado
                                </div>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              ) : (
                /* Formulario para Crear Nuevo Padre */
                <div className="bg-slate-50 dark:bg-black/30 border border-orange-500/30 rounded-2xl p-5 space-y-4 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-orange-400 flex items-center gap-2">
                      <Sparkles size={16} /> Crear Nuevo Producto Padre Oficial
                    </h4>
                    <button
                      type="button"
                      onClick={() => setMostrarCrearNuevo(false)}
                      className="text-xs text-foreground-muted hover:text-foreground font-semibold"
                    >
                      ← Volver a lista
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground-muted mb-1">
                      Nombre Oficial del Modelo Padre:
                    </label>
                    <input 
                      type="text"
                      value={nuevoNombrePadre}
                      onChange={e => setNuevoNombrePadre(e.target.value.toUpperCase())}
                      placeholder="Ej: IPHONE 11 INCELL"
                      className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-2.5 text-xs font-bold text-foreground focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-foreground-muted mb-1">
                        Marca:
                      </label>
                      <input 
                        type="text"
                        value={nuevaMarcaPadre}
                        onChange={e => setNuevaMarcaPadre(e.target.value)}
                        placeholder="Ej: Apple, Samsung..."
                        className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-2.5 text-xs text-foreground focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-foreground-muted mb-1">
                        Calidad:
                      </label>
                      <input 
                        type="text"
                        value={nuevaCalidadPadre}
                        onChange={e => setNuevaCalidadPadre(e.target.value)}
                        placeholder="Ej: Incell, OLED Soft..."
                        className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-2.5 text-xs text-foreground focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-foreground-muted">
                    💡 Al crear este padre, esta pantalla se convertirá en su primer hijo. Las pantallas que ingresen a futuro con este nombre se agruparán aquí en automático.
                  </p>
                </div>
              )}
            </>
          )}

          {/* TAB 2: FUSIONAR PADRES (MERGE MASIVO) */}
          {activeTab === "fusionar" && (
            <div className="space-y-5">
              <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl flex items-start gap-3">
                <GitMerge className="text-orange-400 shrink-0 mt-0.5" size={20} />
                <p className="text-xs text-orange-300 font-medium leading-relaxed">
                  <strong>Fusión Masiva de Modelos:</strong> Selecciona el <strong>Modelo Principal</strong> (el que deseas conservar) y luego marca todos los modelos duplicados o similares que deseas absorber en bloque. Todas las pantallas físicas pasarán al modelo principal sin perder ningún inventario.
                </p>
              </div>

              {/* Paso 1: Seleccionar Modelo Principal */}
              <div>
                <SearchablePadreSelector
                  label="1. Modelo Principal (Se Conserva como Padre)"
                  accentColor="emerald"
                  icon={Crown}
                  selectedId={mergeDestinoId}
                  onSelect={(id) => {
                    setMergeDestinoId(id);
                    setMergeOrigenIds([]);
                  }}
                  modelos={modelos}
                  placeholder="Buscar y seleccionar el modelo que se conservará..."
                />
              </div>

              {mergeDestinoId && (
                <>
                  {/* Sugerencias Inteligentes Detectadas */}
                  {sugerenciasSimilares.length > 0 && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3 animate-in fade-in">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles size={16} className="text-amber-400" />
                          <span className="text-xs font-bold text-amber-300">
                            Modelos similares detectados automáticamente ({sugerenciasSimilares.length}):
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={selectAllSugerencias}
                            className="text-[11px] font-bold text-amber-400 hover:text-white px-2 py-0.5 rounded bg-amber-500/20 transition-colors"
                          >
                            Seleccionar todos
                          </button>
                          <button
                            type="button"
                            onClick={deselectAllSugerencias}
                            className="text-[11px] font-bold text-slate-400 hover:text-white px-2 py-0.5 rounded hover:bg-slate-800 transition-colors"
                          >
                            Deseleccionar
                          </button>
                        </div>
                      </div>

                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                        {sugerenciasSimilares.map(m => {
                          const isChecked = mergeOrigenIds.includes(m.id_modelo_base);
                          return (
                            <label 
                              key={m.id_modelo_base} 
                              className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-all ${
                                isChecked
                                  ? "bg-rose-500/15 border-rose-500/40 text-foreground"
                                  : "bg-slate-900/60 hover:bg-slate-900 border-slate-800 text-foreground-muted"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleOrigenId(m.id_modelo_base)}
                                className="w-4 h-4 rounded text-rose-500 focus:ring-rose-500 border-slate-700 bg-slate-800"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold truncate text-foreground">{m.nombre_oficial}</span>
                                  <span className="text-[10px] text-slate-400 font-mono">ID #{m.id_modelo_base}</span>
                                </div>
                                <span className="text-[10px] text-foreground-muted block mt-0.5">{m.marca} • {m.calidad}</span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Búsqueda manual de otros modelos a absorber */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/30 border border-rose-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                        <ArrowRight size={14} />
                        2. Buscar y marcar otros modelos a absorber:
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        {mergeOrigenIds.length} seleccionado(s)
                      </span>
                    </div>

                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 text-foreground-muted" size={15} />
                      <input
                        type="text"
                        value={busquedaOrigen}
                        onChange={e => setBusquedaOrigen(e.target.value)}
                        placeholder="Escribe para buscar cualquier otro modelo..."
                        className="w-full bg-white dark:bg-slate-900 border border-[var(--surface-border)] rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500/30 transition-all"
                      />
                    </div>

                    {busquedaOrigen.trim() && (
                      <div className="max-h-40 overflow-y-auto space-y-1 rounded-xl border border-[var(--surface-border)] p-1.5 bg-white dark:bg-slate-900/60 shadow-inner">
                        {modelos
                          .filter(m => m.id_modelo_base !== mergeDestinoId)
                          .filter(m => {
                            const term = busquedaOrigen.toLowerCase();
                            return m.nombre_oficial.toLowerCase().includes(term) ||
                              (m.marca && m.marca.toLowerCase().includes(term)) ||
                              (m.calidad && m.calidad.toLowerCase().includes(term)) ||
                              m.id_modelo_base.toString().includes(term);
                          })
                          .slice(0, 30)
                          .map(m => {
                            const isChecked = mergeOrigenIds.includes(m.id_modelo_base);
                            return (
                              <label 
                                key={m.id_modelo_base} 
                                className={`flex items-center gap-2.5 p-2 rounded-lg cursor-pointer text-xs transition-colors ${
                                  isChecked ? "bg-rose-500/20 text-rose-300 font-bold" : "hover:bg-slate-800 text-foreground"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleOrigenId(m.id_modelo_base)}
                                  className="w-4 h-4 rounded text-rose-500 focus:ring-rose-500"
                                />
                                <span className="font-mono text-[10px] text-slate-400">#{m.id_modelo_base}</span>
                                <span className="truncate flex-1">{m.nombre_oficial}</span>
                                <span className="text-[10px] text-foreground-muted">{m.marca}</span>
                              </label>
                            );
                          })}
                      </div>
                    )}

                    {/* Modelos actualmente seleccionados para absorber */}
                    {mergeOrigenIds.length > 0 && (
                      <div className="pt-2 border-t border-[var(--surface-border)]">
                        <p className="text-[11px] font-bold text-foreground-muted mb-2">
                          Modelos que serán absorbidos y desactivados ({mergeOrigenIds.length}):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {mergeOrigenIds.map(id => {
                            const m = modelos.find(x => x.id_modelo_base === id);
                            if (!m) return null;
                            return (
                              <span 
                                key={id} 
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30"
                              >
                                <span className="truncate max-w-[200px]">{m.nombre_oficial}</span>
                                <button 
                                  type="button" 
                                  onClick={() => toggleOrigenId(id)}
                                  className="text-rose-400 hover:text-white"
                                  title="Quitar de la lista de absorción"
                                >
                                  <X size={12} />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

        </div>

        {/* FOOTER */}
        <div className="p-6 border-t border-[var(--surface-border)] bg-slate-50/50 dark:bg-black/40 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-foreground-muted hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            Cancelar
          </button>

          {activeTab === "reasignar" ? (
            mostrarCrearNuevo ? (
              <button
                type="button"
                onClick={handleCrearNuevoPadre}
                disabled={submitting || !nuevoNombrePadre.trim()}
                className="px-6 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-orange-600/30 flex items-center gap-2 disabled:opacity-50"
              >
                {submitting ? "Creando..." : "Crear y Asignar Padre"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReasignar}
                disabled={submitting || !selectedPadreId}
                className="px-6 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-orange-600/30 flex items-center gap-2 disabled:opacity-50"
              >
                {submitting ? "Asignando..." : "Guardar Vinculación"}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handleFusionar}
              disabled={submitting || !mergeDestinoId || mergeOrigenIds.length === 0}
              className="px-6 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-orange-600/30 flex items-center gap-2 disabled:opacity-50"
            >
              <GitMerge size={15} />
              {submitting 
                ? "Fusionando..." 
                : mergeOrigenIds.length > 1
                  ? `Fusionar ${mergeOrigenIds.length} Modelos en el Principal`
                  : `Fusionar en el Principal`
              }
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
