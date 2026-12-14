"use client";

import React, { useState, useEffect } from "react";
import { Bug, RefreshCw, Trash2, Download, AlertTriangle, Calendar, Activity, X, Copy, Check, Bot } from "lucide-react";
import { getLogs, clearLogs } from "./actions";

export default function LogsClient() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  const loadLogs = async () => {
    setLoading(true);
    const res = await getLogs(200); // Traer los ultimos 200 errores
    if (res.success && res.data) {
      setLogs(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleClear = async () => {
    const password = prompt("Ingrese la contraseña de administrador para vaciar el log:");
    if (password !== "sairtech2026") {
      if (password !== null) alert("Contraseña incorrecta.");
      return;
    }
    
    if (confirm("¿Está absolutamente seguro de que desea eliminar todos los registros de error? Esta acción no se puede deshacer.")) {
      const res = await clearLogs();
      if (res.success) {
        setSelectedLog(null);
        loadLogs();
      } else {
        alert("Error al vaciar logs: " + res.error);
      }
    }
  };

  const exportToCSV = () => {
    if (logs.length === 0) {
      alert("No hay errores para exportar.");
      return;
    }

    // Cabeceras
    let csvContent = "ID,FECHA,MODULO,MENSAJE CORTO\n";

    logs.forEach(log => {
      const fecha = log.fecha ? new Date(log.fecha).toLocaleString() : "Desconocida";
      // Sanitizamos para CSV
      const mod = `"${(log.modulo || "").replace(/"/g, '""')}"`;
      const msg = `"${(log.mensaje_corto || "").replace(/"/g, '""')}"`;
      csvContent += `${log.id_error},"${fecha}",${mod},${msg}\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Reporte_Errores_SairTech_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyForAI = () => {
    if (!selectedLog) return;
    const fecha = selectedLog.fecha ? new Date(selectedLog.fecha).toLocaleString('es-HN') : 'Desconocida';
    const report = `## Error Type\n${selectedLog.modulo || 'Sistema'}\n\n## Error Message\n${selectedLog.mensaje_corto || 'Sin mensaje'}\n\n## Build Output\n${selectedLog.detalle_tecnico || 'No hay detalles técnicos disponibles.'}\n\n## Módulo Afectado\n${selectedLog.modulo || 'Desconocido'}\n\n## Descripción del Problema\n${selectedLog.mensaje_corto || 'Sin descripción'}\n\n## Trazabilidad Técnica (Stack Trace)\n${selectedLog.detalle_tecnico || 'No disponible'}\n\n## Información Adicional\n- ID de Error: #${selectedLog.id_error}\n- Fecha y Hora: ${fecha}\n- Sistema: SairTech Web (Next.js)\n`;
    navigator.clipboard.writeText(report).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  const aiPreview = selectedLog ? `## Error Type\n${selectedLog.modulo || 'Sistema'}\n\n## Error Message\n${selectedLog.mensaje_corto || 'Sin mensaje'}\n\n## Módulo Afectado\n${selectedLog.modulo || 'Desconocido'}\n\n## Trazabilidad Técnica\n${(selectedLog.detalle_tecnico || 'No disponible').substring(0, 500)}${(selectedLog.detalle_tecnico?.length || 0) > 500 ? '\n...[ver arriba]' : ''}` : '';

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-140px)] animate-in fade-in zoom-in duration-500">
      
      {/* PANEL IZQUIERDO: LISTA DE ERRORES */}
      <div className="w-full lg:w-[60%] relative group/panel flex flex-col">
        <div className="absolute -inset-0.5 bg-gradient-to-b from-red-500/20 to-transparent rounded-3xl blur opacity-0 group-hover/panel:opacity-100 transition duration-1000"></div>
        <div className="relative h-full flex flex-col glass-panel border border-[var(--surface-border)] rounded-2xl bg-slate-50 dark:bg-black/40 backdrop-blur-2xl shadow-2xl overflow-hidden">
          
          <div className="bg-slate-200/50 dark:bg-slate-800/50 p-4 border-b border-[var(--surface-border)] flex flex-wrap justify-between items-center gap-4">
            <h2 className="text-lg font-bold text-red-500 uppercase tracking-wider flex items-center gap-2">
              <Bug size={20} />
              Registro de Errores ({logs.length})
            </h2>
            
            <div className="flex gap-2">
              <button 
                onClick={loadLogs}
                className="p-2.5 bg-white dark:bg-slate-800 border border-[var(--surface-border)] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shadow-sm text-[var(--foreground-muted)] hover:text-primary shrink-0"
                title="Recargar Lista"
              >
                <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
              </button>
              <button 
                onClick={exportToCSV}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors shadow-sm flex items-center gap-2 text-sm font-bold uppercase"
              >
                <Download size={16} />
                Reporte CSV
              </button>
              <button 
                onClick={handleClear}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-colors shadow-sm flex items-center gap-2 text-sm font-bold uppercase"
                title="Vaciar todo el historial"
              >
                <Trash2 size={16} />
                Vaciar
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto custom-scrollbar p-0">
            <table className="w-full text-sm text-left">
              <thead className="text-[10px] text-foreground-muted uppercase tracking-wider bg-slate-100 dark:bg-slate-800/50 sticky top-0 z-10 shadow-sm backdrop-blur-md">
                <tr>
                  <th className="px-6 py-4 font-black">Fecha</th>
                  <th className="px-6 py-4 font-black">Módulo</th>
                  <th className="px-6 py-4 font-black">Mensaje de Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--surface-border)]">
                {loading && logs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-12 text-center text-foreground-muted">
                      <RefreshCw size={24} className="animate-spin mx-auto mb-2 opacity-50" />
                      Cargando logs...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-12 text-center text-emerald-500 font-medium">
                      <div className="flex flex-col items-center justify-center opacity-70">
                        <Activity size={48} className="mb-4 text-emerald-400" />
                        <p>El sistema está funcionando perfectamente.</p>
                        <p className="text-sm">No se han registrado errores.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr 
                      key={log.id_error}
                      onClick={() => setSelectedLog(log)}
                      className={`hover:bg-red-500/10 transition-colors cursor-pointer group ${
                        selectedLog?.id_error === log.id_error ? 'bg-red-500/20' : ''
                      }`}
                    >
                      <td className="px-6 py-4 font-mono text-xs text-foreground-muted whitespace-nowrap">
                        {log.fecha ? new Date(log.fecha).toLocaleString() : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-block px-2 py-1 bg-slate-200 dark:bg-slate-700 rounded-md text-[10px] font-bold">
                          {log.modulo}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-bold text-red-500 dark:text-red-400 truncate max-w-[200px]" title={log.mensaje_corto}>
                        {log.mensaje_corto}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* PANEL DERECHO: DETALLES DEL ERROR */}
      <div className="w-full lg:w-[40%] relative group/panel flex flex-col">
        <div className="absolute -inset-0.5 bg-gradient-to-b from-red-500/20 to-transparent rounded-3xl blur opacity-0 group-hover/panel:opacity-100 transition duration-1000"></div>
        <div className="relative h-full flex flex-col glass-panel border border-red-500/30 rounded-2xl bg-slate-50 dark:bg-black/40 backdrop-blur-2xl shadow-2xl overflow-hidden">
          
          {selectedLog ? (
            <>
              <div className="bg-red-500/10 p-4 border-b border-red-500/30 flex justify-between items-start">
                <div>
                  <h2 className="text-lg font-bold text-red-500 uppercase tracking-wider flex items-center gap-2 mb-1">
                    <AlertTriangle size={20} />
                    Detalle del Error
                  </h2>
                  <p className="text-xs font-mono text-foreground-muted">ID: #{selectedLog.id_error}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={copyForAI}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-sm border ${copied ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-violet-600 hover:bg-violet-500 text-white border-violet-500'}`}
                    title="Copiar reporte completo para pegar en el chat de IA"
                  >
                    {copied ? <Check size={14} /> : <Bot size={14} />}
                    {copied ? '¡Copiado!' : 'Copiar para IA'}
                  </button>
                  <button 
                    onClick={() => setSelectedLog(null)}
                    className="p-1 hover:bg-red-500/20 text-red-500 rounded-lg transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="p-6 flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-6">
                <div>
                  <h3 className="text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2">Fecha y Hora</h3>
                  <div className="flex items-center gap-2 font-mono text-sm bg-white/50 dark:bg-black/50 p-3 rounded-xl border border-[var(--surface-border)]">
                    <Calendar size={16} className="text-red-400" />
                    {selectedLog.fecha ? new Date(selectedLog.fecha).toLocaleString() : 'Desconocida'}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2">Módulo Afectado</h3>
                  <div className="text-sm font-bold uppercase bg-white/50 dark:bg-black/50 p-3 rounded-xl border border-[var(--surface-border)]">
                    {selectedLog.modulo}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2">Descripción del Problema</h3>
                  <div className="text-sm text-red-600 dark:text-red-400 font-medium bg-red-500/10 p-4 rounded-xl border border-red-500/20">
                    {selectedLog.mensaje_corto}
                  </div>
                </div>

                <div className="flex-1 flex flex-col">
                  <h3 className="text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2">Trazabilidad Técnica (Stack Trace)</h3>
                  <div className="flex-1 bg-black/80 border border-slate-700 rounded-xl p-4 overflow-auto">
                    <pre className="text-xs font-mono text-green-400 whitespace-pre-wrap word-break">
                      {selectedLog.detalle_tecnico || "No hay detalles técnicos disponibles."}
                    </pre>
                  </div>
                </div>
              </div>

              {/* AI REPORT PREVIEW */}
              <div className="border border-violet-500/30 rounded-xl overflow-hidden mx-6 mb-6">
                <div className="bg-violet-500/10 px-4 py-2.5 border-b border-violet-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-violet-400 text-xs font-bold uppercase tracking-wider">
                    <Bot size={14} /> Vista Previa — Reporte para IA
                  </div>
                  <button
                    onClick={copyForAI}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${copied ? 'bg-emerald-500/20 text-emerald-400' : 'bg-violet-500/20 hover:bg-violet-500/30 text-violet-400'}`}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? 'Copiado' : 'Copiar todo'}
                  </button>
                </div>
                <div className="bg-black/60 p-4 max-h-44 overflow-y-auto">
                  <pre className="text-[10px] font-mono text-slate-400 whitespace-pre-wrap">{aiPreview}</pre>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-foreground-muted opacity-60">
              <Bug size={64} className="mb-4" />
              <p className="text-lg font-bold uppercase tracking-wider">Sin Selección</p>
              <p className="text-sm mt-2">Selecciona un error de la lista para ver su trazabilidad técnica.</p>
            </div>
          )}
          
        </div>
      </div>
      
    </div>
  );
}
