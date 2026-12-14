"use client";

import React, { useState, useEffect, useMemo } from "react";
import { X, Search, RotateCcw, AlertTriangle, CheckCircle2, Trash2, Package, Tag, GitMerge, Loader2, RefreshCw } from "lucide-react";
import { getEliminados, restaurarProducto, restaurarVariante, ItemEliminado } from "./actions";

interface PapeleraModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeStoreId: number;
  onRestored: () => void;
}

export default function PapeleraModal({ isOpen, onClose, activeStoreId, onRestored }: PapeleraModalProps) {
  const [items, setItems] = useState<ItemEliminado[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<"todos" | "productos" | "variantes" | "fusionados">("todos");
  const [notification, setNotification] = useState<{ type: "success" | "warning" | "error"; message: string } | null>(null);

  const loadItems = async () => {
    if (!activeStoreId) return;
    setLoading(true);
    setNotification(null);
    try {
      const res = await getEliminados(activeStoreId);
      if (res.success && res.data) {
        setItems(res.data);
      } else {
        setNotification({ type: "error", message: res.error || "Error al cargar la papelera." });
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err?.message || "Error al conectar con el servidor." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadItems();
    }
  }, [isOpen, activeStoreId]);

  const filteredItems = useMemo(() => {
    return items.filter(item => {
      // Filtro por tipo/pestaña
      if (filterType === "productos" && item.tipo !== "PRODUCTO") return false;
      if (filterType === "variantes" && item.tipo !== "VARIANTE") return false;
      if (filterType === "fusionados" && !item.es_fusionado && !item.es_separado) return false;

      // Filtro de búsqueda
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase().trim();
      const matchName = item.nombre.toLowerCase().includes(term);
      const matchCodeOrig = item.codigo_original.toLowerCase().includes(term);
      const matchCodeAct = item.codigo_actual.toLowerCase().includes(term);
      const matchCat = item.categoria.toLowerCase().includes(term);
      const matchParent = item.nombre_padre?.toLowerCase().includes(term);

      return matchName || matchCodeOrig || matchCodeAct || matchCat || matchParent;
    });
  }, [items, filterType, searchTerm]);

  const counts = useMemo(() => {
    const total = items.length;
    const prods = items.filter(i => i.tipo === "PRODUCTO").length;
    const vars = items.filter(i => i.tipo === "VARIANTE").length;
    const fus = items.filter(i => i.es_fusionado || i.es_separado).length;
    return { total, prods, vars, fus };
  }, [items]);

  const handleRestaurar = async (item: ItemEliminado) => {
    // Si proviene de un merge, advertir al usuario explícitamente
    if (item.es_fusionado) {
      const ok = window.confirm(
        `⚠️ ATENCIÓN: Este producto fue FUSIONADO como variante de otro producto y sus existencias fueron transferidas.\n\nSi lo restauras, volverá a crearse como producto independiente activo con STOCK EN 0 para evitar duplicar existencias.\n\n¿Estás seguro de que deseas restaurarlo?`
      );
      if (!ok) return;
    } else {
      const itemText = item.tipo === "PRODUCTO" ? `el producto "${item.nombre}"` : `la variante "${item.nombre}"`;
      const ok = window.confirm(`¿Deseas restaurar ${itemText} al inventario activo?`);
      if (!ok) return;
    }

    const uniqueKey = `${item.tipo}_${item.id}`;
    setRestoringId(uniqueKey);
    setNotification(null);

    try {
      let res;
      if (item.tipo === "PRODUCTO") {
        res = await restaurarProducto(item.id_producto, activeStoreId, 1);
      } else {
        res = await restaurarVariante(item.id_variante!, activeStoreId, 1);
      }

      if (res.success) {
        let msg = `¡${item.tipo === "PRODUCTO" ? "Producto" : "Variante"} restaurado(a) con éxito!`;
        if (res.codigo_asignado) {
          msg += ` Código asignado: "${res.codigo_asignado}".`;
        }
        if (res.warning) {
          msg += ` ⚠️ Aviso: ${res.warning}`;
        }
        setNotification({
          type: res.warning ? "warning" : "success",
          message: msg
        });

        // Recargar papelera y notificar al cliente principal
        await loadItems();
        onRestored();
      } else {
        setNotification({
          type: "error",
          message: res.error || "No se pudo restaurar el elemento."
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err?.message || "Error al procesar la restauración."
      });
    } finally {
      setRestoringId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-[var(--surface-border)] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--surface-border)] bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center border border-rose-500/20">
              <Trash2 size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                Papelera / Eliminados
                <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-semibold border border-rose-200 dark:border-rose-800">
                  {counts.total} en total
                </span>
              </h2>
              <p className="text-xs text-foreground-muted">
                Recupera productos o variantes eliminadas sin romper índices de códigos de barras ni duplicar stock.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadItems}
              disabled={loading}
              className="p-2 text-foreground-muted hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              title="Refrescar lista"
            >
              <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-foreground-muted hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Notifications Banner */}
        {notification && (
          <div
            className={`p-4 border-b flex items-start gap-3 ${
              notification.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                : notification.type === "warning"
                ? "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400"
                : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
            }`}
          >
            {notification.type === "success" ? (
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            )}
            <div className="text-sm flex-1">{notification.message}</div>
            <button
              onClick={() => setNotification(null)}
              className="text-xs opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {/* Search & Tabs */}
        <div className="p-4 border-b border-[var(--surface-border)] flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-50/30 dark:bg-slate-900/40">
          {/* Quick Search */}
          <div className="relative w-full sm:w-80">
            <Search size={16} className="absolute left-3 top-3 text-foreground-muted" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nombre o código anterior..."
              className="w-full bg-white dark:bg-slate-950 border border-[var(--surface-border)] rounded-lg pl-9 pr-3 py-2 text-xs text-foreground focus:outline-none focus:border-blue-500 transition-colors"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-2.5 text-xs text-foreground-muted hover:text-foreground"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setFilterType("todos")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filterType === "todos"
                  ? "bg-slate-800 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-foreground-muted hover:text-foreground"
              }`}
            >
              Todos ({counts.total})
            </button>
            <button
              onClick={() => setFilterType("productos")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                filterType === "productos"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-foreground-muted hover:text-foreground"
              }`}
            >
              <Package size={13} />
              <span>Productos ({counts.prods})</span>
            </button>
            <button
              onClick={() => setFilterType("variantes")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                filterType === "variantes"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-foreground-muted hover:text-foreground"
              }`}
            >
              <Tag size={13} />
              <span>Variantes ({counts.vars})</span>
            </button>
            <button
              onClick={() => setFilterType("fusionados")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                filterType === "fusionados"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-foreground-muted hover:text-foreground"
              }`}
            >
              <GitMerge size={13} />
              <span>Fusionados ({counts.fus})</span>
            </button>
          </div>
        </div>

        {/* Content Table / List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="py-16 text-center text-foreground-muted flex flex-col items-center justify-center gap-3">
              <Loader2 size={32} className="animate-spin text-blue-500" />
              <p className="text-sm">Cargando elementos eliminados...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-16 text-center text-foreground-muted flex flex-col items-center justify-center gap-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <Trash2 size={24} />
              </div>
              <p className="text-sm font-medium">No se encontraron elementos en la papelera.</p>
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="text-xs text-blue-500 hover:underline"
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>
          ) : (
            filteredItems.map((item) => {
              const uniqueKey = `${item.tipo}_${item.id}`;
              const isRestoring = restoringId === uniqueKey;

              return (
                <div
                  key={uniqueKey}
                  className="bg-white dark:bg-slate-950 border border-[var(--surface-border)] rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-sm"
                >
                  {/* Left: Info */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center flex-wrap gap-2">
                      {/* Type Badge */}
                      {item.tipo === "PRODUCTO" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                          <Package size={12} /> Producto
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                          <Tag size={12} /> Variante
                        </span>
                      )}

                      {/* Origin badges */}
                      {item.es_fusionado && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          <GitMerge size={12} /> Fusionado en Variante
                        </span>
                      )}

                      {item.es_separado && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                          Separado a Producto
                        </span>
                      )}

                      {item.es_variable && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Tiene {item.variantes_count || 0} variantes
                        </span>
                      )}

                      <span className="text-xs text-foreground-muted">
                        {item.categoria}
                      </span>
                    </div>

                    {/* Name */}
                    <div className="font-semibold text-sm text-foreground break-words">
                      {item.nombre}
                    </div>

                    {/* Parent info if variant */}
                    {item.tipo === "VARIANTE" && item.nombre_padre && (
                      <div className="text-xs text-foreground-muted flex items-center gap-1.5">
                        <span>Producto Padre:</span>
                        <span className="font-medium text-foreground">{item.nombre_padre}</span>
                        {item.padre_eliminado && (
                          <span className="text-[10px] bg-rose-500/10 text-rose-500 border border-rose-500/20 px-1.5 py-0.2 rounded font-medium">
                            Padre inactivo (se reactivará)
                          </span>
                        )}
                      </div>
                    )}

                    {/* Codes */}
                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-foreground-muted pt-0.5">
                      <div>
                        Código Original:{" "}
                        <span className="font-mono font-medium text-foreground">
                          {item.codigo_original || "(Sin código previo)"}
                        </span>
                      </div>
                      {item.codigo_actual && item.codigo_actual !== item.codigo_original && (
                        <div>
                          Archivo:{" "}
                          <span className="font-mono text-xs opacity-60">
                            {item.codigo_actual}
                          </span>
                        </div>
                      )}
                      <div>
                        Precio Venta:{" "}
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          L. {item.precio_venta.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => handleRestaurar(item)}
                      disabled={isRestoring || loading}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 disabled:pointer-events-none"
                    >
                      {isRestoring ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Restaurando...</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw size={14} />
                          <span>Restaurar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--surface-border)] bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between text-xs text-foreground-muted">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Restaurar libera prefijos de borrado (`DEL_`) y valida colisiones `@unique` en SQL Server.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-foreground rounded-lg font-medium transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
