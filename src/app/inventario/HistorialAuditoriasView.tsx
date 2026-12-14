"use client";

import React, { useState, useEffect, useMemo } from "react";
import { 
  History, RotateCcw, CheckCircle2, AlertTriangle, Eye, RefreshCw, 
  Search, Filter, MapPin, User, Calendar, Clock, ArrowRightLeft, 
  AlertOctagon, X, ShieldAlert, ArrowDownRight, ArrowUpRight, Check
} from "lucide-react";
import { getHistorialAuditorias, revertirAuditoria } from "./actions";
import PinAuthModal from "@/components/ui/PinAuthModal";

interface HistorialAuditoriasViewProps {
  tiendaId: number;
  tiendas: any[];
  onReverted?: () => void;
}

export default function HistorialAuditoriasView({
  tiendaId,
  tiendas,
  onReverted
}: HistorialAuditoriasViewProps) {
  const [lotes, setLotes] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<'all' | 'Aplicada' | 'Revertida'>('all');
  
  // Modal de detalles
  const [selectedLote, setSelectedLote] = useState<any | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState<boolean>(false);

  // Modal de reversión con PIN
  const [loteToRevert, setLoteToRevert] = useState<any | null>(null);
  const [isPinModalOpen, setIsPinModalOpen] = useState<boolean>(false);
  const [isReverting, setIsReverting] = useState<boolean>(false);

  // Notificaciones
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const loadHistorial = async () => {
    if (!tiendaId) {
      setLotes([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const res = await getHistorialAuditorias(tiendaId);
    if (res.success && res.data) {
      setLotes(res.data);
    } else {
      showToast(res.error || "No se pudo cargar el historial.", "error");
    }
    setLoading(false);
  };

  useEffect(() => {
    loadHistorial();
  }, [tiendaId]);

  // Filtrado de lotes
  const filteredLotes = useMemo(() => {
    return lotes.filter((lote) => {
      if (filterStatus !== 'all' && lote.estado !== filterStatus) {
        return false;
      }

      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchId = String(lote.id_lote).includes(query);
        const matchUbicacion = (lote.nombre_ubicacion || "").toLowerCase().includes(query);
        const matchUsuario = (lote.Usuario?.usuario || "").toLowerCase().includes(query);
        const matchUsuarioRevierte = (lote.UsuarioRevierte?.usuario || "").toLowerCase().includes(query);
        return matchId || matchUbicacion || matchUsuario || matchUsuarioRevierte;
      }

      return true;
    });
  }, [lotes, filterStatus, searchTerm]);

  // KPIs
  const stats = useMemo(() => {
    const total = lotes.length;
    const aplicadas = lotes.filter(l => l.estado === 'Aplicada').length;
    const revertidas = lotes.filter(l => l.estado === 'Revertida').length;
    return { total, aplicadas, revertidas };
  }, [lotes]);

  // Iniciar flujo de reversión
  const handleInitiateRevert = (lote: any) => {
    if (lote.estado === 'Revertida') {
      showToast("Este lote ya fue revertido con anterioridad.", "warning");
      return;
    }
    setLoteToRevert(lote);
    setIsPinModalOpen(true);
  };

  // Ejecución transaccional tras autorización por PIN
  const handleAuthRevertSuccess = async (authUser: any) => {
    setIsPinModalOpen(false);
    if (!loteToRevert) return;

    let userPerms = authUser.permisos || {};
    if (typeof userPerms === 'string') {
      try { userPerms = JSON.parse(userPerms); } catch (e) {}
    }

    const tienePermiso = authUser.rol === 'Administrador' || 
                         Boolean(userPerms.autorizar_auditoria) || 
                         Boolean(userPerms.permiso_auditoria) ||
                         Boolean(authUser.permiso_auditoria);

    if (!tienePermiso) {
      showToast("Acción denegada: Se requiere rol de Administrador o permiso para autorizar la reversión.", "error");
      return;
    }

    setIsReverting(true);
    const res = await revertirAuditoria({
      idLote: loteToRevert.id_lote,
      usuarioId: authUser.id,
      motivo: "Reversión segura de auditoría (Ctrl+Z) autorizada por usuario"
    });
    setIsReverting(false);

    if (res.success) {
      showToast(res.message || "Auditoría revertida con éxito.", "success");
      setLoteToRevert(null);
      if (selectedLote && selectedLote.id_lote === loteToRevert.id_lote) {
        setIsDetailsOpen(false);
      }
      await loadHistorial();
      if (onReverted) onReverted();
    } else {
      showToast(res.error || "Ocurrió un error al revertir la auditoría.", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div 
          className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-5 py-3 rounded-xl shadow-2xl text-white font-medium text-sm transition-all transform animate-in slide-in-from-top-4 ${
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

      {/* 1. Header & KPIs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 rounded-xl border border-purple-200 dark:border-purple-800/40">
              <History className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Historial y Reversión Segura de Auditorías
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 font-bold">
                  Ctrl + Z
                </span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Lotes de conteo físico aplicados. Puedes revertir cualquier lote aplicando la matemática inversa sobre el stock actual sin afectar las ventas intermedias.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadHistorial}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {/* Resumen en Tarjetas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Lotes</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</p>
          </div>
          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl p-4">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Auditorías Activas</p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">{stats.aplicadas}</p>
          </div>
          <div className="bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/50 rounded-xl p-4">
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 uppercase tracking-wider">Auditorías Revertidas</p>
            <p className="text-2xl font-black text-rose-700 dark:text-rose-400 mt-1">{stats.revertidas}</p>
          </div>
        </div>
      </div>

      {/* 2. Filtros y Búsqueda */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por Lote #, ubicación o auditor..."
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
            }`}
          >
            Todos ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('Aplicada')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
              filterStatus === 'Aplicada'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Aplicadas ({stats.aplicadas})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('Revertida')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
              filterStatus === 'Revertida'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Revertidas ({stats.revertidas})
          </button>
        </div>
      </div>

      {/* 3. Tabla de Lotes de Auditoría */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-500 dark:text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-purple-600" />
            <p className="text-sm font-semibold">Cargando historial de auditorías...</p>
          </div>
        ) : filteredLotes.length === 0 ? (
          <div className="py-16 text-center text-slate-500 dark:text-slate-400">
            <History className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-base font-bold text-slate-800 dark:text-slate-200">No se encontraron lotes de auditoría</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {searchTerm ? "Ningún lote coincide con tu búsqueda." : "Aún no se han ejecutado auditorías en esta tienda."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Lote #</th>
                  <th className="py-3 px-4">Fecha y Hora</th>
                  <th className="py-3 px-4">Ubicación Auditada</th>
                  <th className="py-3 px-4">Auditor</th>
                  <th className="py-3 px-4 text-center">Descuadres / Items</th>
                  <th className="py-3 px-4 text-center">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredLotes.map((lote) => {
                  const isRevertida = lote.estado === 'Revertida';
                  const fechaObj = new Date(lote.fecha);

                  return (
                    <tr 
                      key={lote.id_lote} 
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                        isRevertida ? 'opacity-85 bg-slate-50/50 dark:bg-slate-950/20' : ''
                      }`}
                    >
                      {/* ID del Lote */}
                      <td className="py-3 px-4 font-mono font-bold text-purple-700 dark:text-purple-300">
                        #LOTE-{lote.id_lote}
                      </td>

                      {/* Fecha */}
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        <div className="font-semibold">{fechaObj.toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          {fechaObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      {/* Ubicación */}
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                          <MapPin className="w-3.5 h-3.5 text-purple-600" />
                          {lote.nombre_ubicacion || 'General'}
                        </span>
                      </td>

                      {/* Auditor */}
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                        <span className="text-blue-600 dark:text-blue-400 font-semibold">
                          @{lote.Usuario?.usuario || 'desconocido'}
                        </span>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {lote.Usuario?.rol || 'Personal'}
                        </div>
                      </td>

                      {/* Resumen */}
                      <td className="py-3 px-4 text-center">
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {lote.total_descuadres}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-[11px] ml-1">
                          / {lote.total_articulos} artículos
                        </span>
                      </td>

                      {/* Estado */}
                      <td className="py-3 px-4 text-center">
                        {!isRevertida ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Aplicada
                          </span>
                        ) : (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/60 shadow-2xs">
                              <RotateCcw className="w-3.5 h-3.5" />
                              Revertida
                            </span>
                            {lote.UsuarioRevierte && (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                por @{lote.UsuarioRevierte.usuario}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLote(lote);
                              setIsDetailsOpen(true);
                            }}
                            className="p-1.5 sm:px-3 sm:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                            title="Ver detalle de productos y diferencias"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Detalles</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleInitiateRevert(lote)}
                            disabled={isRevertida || isReverting}
                            className={`p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs ${
                              !isRevertida
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700/60 cursor-pointer active:scale-95'
                                : 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-600 border border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-50'
                            }`}
                            title={isRevertida ? "Este lote ya fue revertido" : "Deshacer auditoría y restaurar stock matemáticamente"}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Deshacer (Ctrl+Z)</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 4. MODAL DE DETALLES DEL LOTE DE AUDITORÍA */}
      {/* ========================================================================= */}
      {isDetailsOpen && selectedLote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header del Modal */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 rounded-xl">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    Detalles de Auditoría: <span className="font-mono text-purple-600 dark:text-purple-400">#LOTE-{selectedLote.id_lote}</span>
                    {selectedLote.estado === 'Aplicada' ? (
                      <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Aplicada
                      </span>
                    ) : (
                      <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        Revertida
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Ubicación: <strong>{selectedLote.nombre_ubicacion || 'General'}</strong> • Fecha: {new Date(selectedLote.fecha).toLocaleString()} • Auditor: @{selectedLote.Usuario?.usuario}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDetailsOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Aviso si fue revertida */}
            {selectedLote.estado === 'Revertida' && (
              <div className="bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900/60 px-5 py-3 flex items-center gap-2 text-xs text-rose-900 dark:text-rose-200">
                <RotateCcw className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>
                  Este lote fue <strong>revertido</strong> el {selectedLote.fecha_reversion ? new Date(selectedLote.fecha_reversion).toLocaleString() : ''} por <strong>@{selectedLote.UsuarioRevierte?.usuario || 'admin'}</strong>. Los ajustes aplicados originalmente fueron invertidos matemáticamente.
                </span>
              </div>
            )}

            {/* Contenido: Tabla de Productos del Lote */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-bold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Producto / Código</th>
                      <th className="py-2.5 px-3 text-center">Esperado</th>
                      <th className="py-2.5 px-3 text-center">Físico</th>
                      <th className="py-2.5 px-3 text-center">Diferencia</th>
                      <th className="py-2.5 px-3">Tipo de Ajuste</th>
                      <th className="py-2.5 px-3 text-right">Destino / Origen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedLote.Detalles && selectedLote.Detalles.length > 0 ? (
                      selectedLote.Detalles.map((det: any) => (
                        <tr key={det.id_detalle} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {det.nombre_producto}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {det.codigo_barras || 'Sin código'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-300 font-medium">
                            {det.cantidad_esperada}
                          </td>
                          <td className="py-2.5 px-3 text-center font-black text-slate-900 dark:text-white">
                            {det.cantidad_fisica}
                          </td>
                          <td className="py-2.5 px-3 text-center font-extrabold">
                            {det.diferencia === 0 ? (
                              <span className="text-slate-400">0</span>
                            ) : det.diferencia > 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">+{det.diferencia}</span>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400">{det.diferencia}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {det.tipo_ajuste === 'TRANSFERENCIA' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800">
                                <ArrowRightLeft className="w-3 h-3" />
                                Transferencia de Ubicación
                              </span>
                            ) : det.tipo_ajuste === 'MERMA' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                                <AlertOctagon className="w-3 h-3" />
                                Merma / Pérdida Confirmada
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                                Ajuste de Cantidad
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300 font-medium">
                            {det.nombre_ubicacion_destino ? (
                              <span className="text-purple-600 dark:text-purple-400 font-bold">
                                📍 {det.nombre_ubicacion_destino}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No hay detalles registrados para este lote.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer del Modal */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Total de registros: {selectedLote.Detalles?.length || 0}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDetailsOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cerrar
                </button>

                {selectedLote.estado === 'Aplicada' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDetailsOpen(false);
                      handleInitiateRevert(selectedLote);
                    }}
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-amber-600/30 flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Deshacer esta Auditoría (Ctrl+Z)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL DE AUTORIZACIÓN POR PIN PARA REVERSIÓN */}
      {/* ========================================================================= */}
      {isPinModalOpen && loteToRevert && (
        <PinAuthModal
          title={`Autorizar Reversión de Auditoría Lote #${loteToRevert.id_lote}`}
          description={`Esta acción revertirá matemáticamente los ${loteToRevert.total_descuadres} ajustes sobre el stock actual de los productos y restaurará las ubicaciones transferidas. Ingrese su PIN de Administrador o usuario autorizado.`}
          requiredPermission="autorizar_auditoria"
          onSuccess={handleAuthRevertSuccess}
          onCancel={() => {
            setIsPinModalOpen(false);
            setLoteToRevert(null);
          }}
        />
      )}
    </div>
  );
}
