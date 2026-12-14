"use client";

import React, { useState, useEffect } from "react";
import { AlertTriangle, PackageSearch, RefreshCw } from "lucide-react";
import { getInventarioDefectuoso, updateEstadoDefectuoso } from "./actions";

export default function DefectuososTab({ storeId }: { storeId: number }) {
  const [defectuosos, setDefectuosos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    const res = await getInventarioDefectuoso(storeId);
    if (res.success) {
      setDefectuosos(res.data!);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [storeId]);

  const handleUpdateEstado = async (id: number, nuevoEstado: string) => {
    const res = await updateEstadoDefectuoso(id, nuevoEstado);
    if (res.success) {
      loadData();
    } else {
      alert(res.error);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-500 mt-4">
      <div className="flex justify-between items-center bg-orange-500/10 border border-orange-500/20 p-4 rounded-xl">
        <div className="flex items-center text-orange-600 dark:text-orange-400">
          <AlertTriangle size={24} className="mr-3" />
          <div>
            <h2 className="font-bold text-lg">Historial de Productos Defectuosos</h2>
            <p className="text-sm opacity-80">Productos que fueron retirados del inventario activo por fallas.</p>
          </div>
        </div>
        <button onClick={loadData} className="p-2 bg-white dark:bg-black/40 hover:bg-slate-100 rounded-lg text-foreground transition-colors border border-[var(--surface-border)]">
          <RefreshCw size={18} />
        </button>
      </div>

      <div className="border border-[var(--surface-border)] rounded-lg overflow-hidden bg-white dark:bg-black/20">
        <table className="w-full text-left text-sm">
          <thead className="bg-white dark:bg-black/40 text-blue-600 dark:text-blue-400">
            <tr>
              <th className="p-3">Fecha</th>
              <th className="p-3">Producto</th>
              <th className="p-3 text-center">Cant.</th>
              <th className="p-3">Motivo</th>
              <th className="p-3">Usuario</th>
              <th className="p-3">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--surface-border)]">
            {loading ? (
              <tr><td colSpan={6} className="p-4 text-center text-foreground-muted">Cargando defectuosos...</td></tr>
            ) : defectuosos.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-foreground-muted">
                  <PackageSearch size={48} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                  <p>No hay productos defectuosos reportados en esta sucursal.</p>
                </td>
              </tr>
            ) : (
              defectuosos.map(d => (
                <tr key={d.id_defecto} className="hover:bg-white/5">
                  <td className="p-3 text-foreground-muted">{new Date(d.fecha).toLocaleDateString()}</td>
                  <td className="p-3 font-medium">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>{d.producto}</span>
                      {d.variante && (
                        <span className="text-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 px-2 py-0.5 rounded font-bold">
                          🏷️ {d.variante}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-foreground-muted mt-0.5">
                      {d.variante ? (d.codigo_variante || 'Sin código') : d.codigo}
                    </div>
                  </td>
                  <td className="p-3 text-center font-bold text-red-500">{d.cantidad}</td>
                  <td className="p-3 text-foreground-muted">{d.motivo}</td>
                  <td className="p-3 text-blue-600 dark:text-blue-400 font-medium">@{d.usuario}</td>
                  <td className="p-3">
                    <select
                      value={d.estado}
                      onChange={(e) => handleUpdateEstado(d.id_defecto, e.target.value)}
                      className={`text-xs font-bold px-2 py-1 border rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/50 ${
                        d.estado === 'Devuelto al Proveedor' ? 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800' :
                        d.estado === 'Desechado' ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800' :
                        'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800'
                      }`}
                    >
                      <option value="Pendiente">Pendiente</option>
                      <option value="Devuelto al Proveedor">Devuelto al Proveedor</option>
                      <option value="Desechado">Desechado</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
