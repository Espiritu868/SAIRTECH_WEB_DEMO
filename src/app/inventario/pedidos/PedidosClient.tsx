"use client";
import React, { useEffect, useState, useMemo } from "react";
import { useStore } from "@/context/StoreContext";
import { getSugerenciasPedido, ignorarProducto, SugerenciaPedido } from "./actions";
import { 
  Search, FileText, Send, ShoppingCart, Loader2, 
  Package, Coins, CheckSquare, Layers, EyeOff 
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export default function PedidosClient() {
  const { activeStoreId, boundStoreName } = useStore();
  const [data, setData] = useState<SugerenciaPedido[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filtros y Selección
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProveedor, setSelectedProveedor] = useState<string>("TODOS");
  const [selectedCategoria, setSelectedCategoria] = useState<string>("TODAS");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!activeStoreId) return;
    loadData();
  }, [activeStoreId]);

  const loadData = async () => {
    setLoading(true);
    const res = await getSugerenciasPedido(activeStoreId!);
    if (res.success && res.data) {
      setData(res.data);
      // Seleccionar todos por defecto
      setSelectedIds(new Set(res.data.map(d => d.id_key)));
    }
    setLoading(false);
  };

  // Extraer opciones únicas para filtros
  const proveedores = useMemo(() => ["TODOS", ...Array.from(new Set(data.map(d => d.proveedor || "Sin Proveedor")))], [data]);
  const categorias = useMemo(() => ["TODAS", ...Array.from(new Set(data.map(d => d.categoria || "Sin Categoría")))], [data]);

  // Filtrar data
  const filteredData = useMemo(() => {
    return data.filter(item => {
      const matchSearch = item.nombre.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (item.codigo_barras && item.codigo_barras.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchProv = selectedProveedor === "TODOS" || item.proveedor === selectedProveedor;
      const matchCat = selectedCategoria === "TODAS" || item.categoria === selectedCategoria;
      return matchSearch && matchProv && matchCat;
    });
  }, [data, searchTerm, selectedProveedor, selectedCategoria]);

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredData.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredData.map(d => d.id_key)));
    }
  };

  const toggleSelect = (idKey: string) => {
    const next = new Set(selectedIds);
    if (next.has(idKey)) next.delete(idKey);
    else next.add(idKey);
    setSelectedIds(next);
  };

  const handleUpdateCantidad = (idKey: string, newQty: number) => {
    const val = Math.max(1, isNaN(newQty) ? 1 : newQty);
    setData(prev => prev.map(item => {
      if (item.id_key === idKey) {
        return { ...item, sugerencia_pedir: val };
      }
      return item;
    }));
  };

  const ignorarProductoLocal = async (item: SugerenciaPedido) => {
    if (!confirm(`¿Ocultar "${item.nombre}" de las sugerencias? (Su stock mínimo cambiará a -1)`)) return;
    
    // Optimistic UI update
    setData(prev => prev.filter(p => p.id_key !== item.id_key));
    
    const res = await ignorarProducto(item.id_producto, activeStoreId!);
    
    if (!res.success) {
      alert("Error: " + res.error);
      loadData(); // revert
    }
  };

  // ACCIONES Y TOTALES DINÁMICOS
  const getSelectedItems = () => data.filter(d => selectedIds.has(d.id_key));

  const summary = useMemo(() => {
    const selected = data.filter(d => selectedIds.has(d.id_key));
    const totalItems = selected.length;
    const totalUnidades = selected.reduce((sum, item) => sum + (item.sugerencia_pedir || 0), 0);
    const inversionTotal = selected.reduce((sum, item) => sum + ((item.precio_costo || 0) * (item.sugerencia_pedir || 0)), 0);

    return {
      totalItems,
      totalUnidades,
      inversionTotal
    };
  }, [data, selectedIds]);

  const generarPDF = () => {
    const items = getSelectedItems();
    if (items.length === 0) return alert("Selecciona al menos un producto para generar el PDF.");

    // Agrupar por proveedor
    const agrupados = items.reduce((acc, item) => {
      const prov = item.proveedor || "Sin Proveedor";
      if (!acc[prov]) acc[prov] = [];
      acc[prov].push(item);
      return acc;
    }, {} as Record<string, SugerenciaPedido[]>);

    const doc = new jsPDF();
    let currentY = 15;

    doc.setFontSize(18);
    doc.text(`Orden de Compra - ${boundStoreName || 'Sucursal'}`, 14, currentY);
    currentY += 8;
    doc.setFontSize(10);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-HN')} | Total Estimado: L. ${summary.inversionTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 14, currentY);
    currentY += 10;

    for (const [prov, prods] of Object.entries(agrupados)) {
      doc.setFontSize(13);
      doc.setTextColor(0, 51, 102);
      doc.text(`Proveedor: ${prov}`, 14, currentY);
      currentY += 4;

      let subtotalProv = 0;
      const tableData = prods.map(p => {
        const subtotal = p.precio_costo * p.sugerencia_pedir;
        subtotalProv += subtotal;
        return [
          p.codigo_barras ? `${p.nombre} (${p.codigo_barras})` : p.nombre,
          p.categoria,
          p.stock_actual.toString(),
          p.tasa_venta,
          p.sugerencia_pedir.toString(),
          `L. ${p.precio_costo.toFixed(2)}`,
          `L. ${subtotal.toFixed(2)}`
        ];
      });

      autoTable(doc, {
        startY: currentY,
        head: [['Producto / Variante', 'Categoría', 'Stock', 'Velocidad', 'Cant.', 'Costo Unit.', 'Subtotal']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [41, 128, 185] },
        styles: { fontSize: 8 },
      });

      currentY = (doc as any).lastAutoTable.finalY + 6;
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.text(`Subtotal Proveedor: L. ${subtotalProv.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 14, currentY);
      currentY += 12;
    }

    doc.save(`Pedido_${boundStoreName ? boundStoreName.replace(/\s+/g, '_') : 'Tienda'}_${new Date().getTime()}.pdf`);
  };

  const enviarWhatsApp = () => {
    const items = getSelectedItems();
    if (items.length === 0) return alert("Selecciona al menos un producto.");

    let mensaje = `*NUEVO PEDIDO DE COMPRA - ${boundStoreName || 'Sucursal'}*\n`;
    mensaje += `Fecha: ${new Date().toLocaleDateString('es-HN')}\n\n`;

    const agrupados = items.reduce((acc, item) => {
      const prov = item.proveedor || "Sin Proveedor";
      if (!acc[prov]) acc[prov] = [];
      acc[prov].push(item);
      return acc;
    }, {} as Record<string, SugerenciaPedido[]>);

    for (const [prov, prods] of Object.entries(agrupados)) {
      mensaje += `*📦 Proveedor: ${prov}*\n`;
      let subtotalProv = 0;
      prods.forEach(p => {
        const sub = p.precio_costo * p.sugerencia_pedir;
        subtotalProv += sub;
        mensaje += `- ${p.sugerencia_pedir}x ${p.nombre} (Costo: L. ${p.precio_costo.toFixed(2)})\n`;
      });
      mensaje += `*Subtotal estimado: L. ${subtotalProv.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*\n\n`;
    }

    mensaje += `*INVERSIÓN TOTAL ESTIMADA: L. ${summary.inversionTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*\n\n`;
    mensaje += `Por favor, confirmar disponibilidad y tiempo estimado de entrega.`;
    
    const url = `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
    window.open(url, '_blank');
  };

  if (!activeStoreId) {
    return <div className="p-8 text-center text-red-500 font-bold">Por favor seleccione una sucursal activa primero.</div>;
  }

  return (
    <div className="space-y-6 pb-28">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-[var(--surface)] p-6 rounded-2xl border border-[var(--surface-border)] shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-foreground flex items-center gap-2">
            <ShoppingCart className="text-blue-500" />
            Pedidos a Proveedor
          </h1>
          <p className="text-sm text-foreground-muted">Sugerencias inteligentes basadas en stock crítico y rotación real de ventas.</p>
        </div>
        
        <div className="flex flex-wrap gap-3">
          <button 
            onClick={generarPDF} 
            disabled={loading || selectedIds.size === 0} 
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold rounded-xl transition-all disabled:opacity-50 cursor-pointer shadow-sm"
          >
            <FileText size={18} /> Exportar PDF
          </button>
          <button 
            onClick={enviarWhatsApp} 
            disabled={loading || selectedIds.size === 0} 
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 cursor-pointer shadow-sm"
          >
            <Send size={18} /> Enviar WhatsApp
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl p-4 shadow-sm flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" size={18} />
          <input 
            type="text" 
            placeholder="Buscar por nombre o código de barras..." 
            className="w-full bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap sm:flex-nowrap gap-2">
          <select 
            value={selectedProveedor} 
            onChange={(e) => setSelectedProveedor(e.target.value)} 
            className="bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none"
          >
            {proveedores.map(p => <option key={p!} value={p!}>Proveedor: {p}</option>)}
          </select>
          <select 
            value={selectedCategoria} 
            onChange={(e) => setSelectedCategoria(e.target.value)} 
            className="bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none"
          >
            {categorias.map(c => <option key={c!} value={c!}>Categoría: {c}</option>)}
          </select>
        </div>
      </div>

      {/* Tabla de Sugerencias */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--surface-border)] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3">
            <Loader2 size={36} className="animate-spin text-blue-500" />
            <p className="text-sm font-semibold text-foreground-muted">Calculando rotación y sugerencias de compra...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="p-16 text-center text-foreground-muted flex flex-col items-center justify-center gap-2">
            <Package className="w-10 h-10 opacity-40 text-blue-500" />
            <p className="font-medium">No hay sugerencias de pedidos para los filtros aplicados.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/50 border-b border-[var(--surface-border)]">
                <tr>
                  <th className="p-4 font-bold text-foreground-muted w-10 whitespace-nowrap">
                    <input 
                      type="checkbox" 
                      checked={selectedIds.size === filteredData.length && filteredData.length > 0} 
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="p-4 font-bold text-foreground-muted">Producto / Variante</th>
                  <th className="p-4 font-bold text-foreground-muted whitespace-nowrap">Categoría</th>
                  <th className="p-4 font-bold text-foreground-muted whitespace-nowrap">Proveedor</th>
                  <th className="p-4 font-bold text-foreground-muted whitespace-nowrap">Stock Actual</th>
                  <th className="p-4 font-bold text-foreground-muted whitespace-nowrap">Costo Unitario</th>
                  <th className="p-4 font-bold text-foreground-muted whitespace-nowrap">Rotación (30d)</th>
                  <th className="p-4 font-bold text-foreground-muted text-center whitespace-nowrap">Cant. Sugerida</th>
                  <th className="p-4 font-bold text-foreground-muted text-right whitespace-nowrap">Subtotal</th>
                  <th className="p-4 font-bold text-foreground-muted text-right whitespace-nowrap">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--surface-border)]">
                {filteredData.map(item => {
                  const isChecked = selectedIds.has(item.id_key);
                  const subtotalItem = item.precio_costo * item.sugerencia_pedir;

                  return (
                    <tr 
                      key={item.id_key} 
                      className={`transition-colors ${
                        isChecked 
                          ? 'bg-blue-50/20 dark:bg-blue-950/10 hover:bg-blue-50/40 dark:hover:bg-blue-950/20' 
                          : 'opacity-60 hover:opacity-100 hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
                      }`}
                    >
                      <td className="p-4 whitespace-nowrap">
                        <input 
                          type="checkbox" 
                          checked={isChecked} 
                          onChange={() => toggleSelect(item.id_key)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="p-4 min-w-[220px]">
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span>{item.nombre}</span>
                          {item.is_variant && (
                            <span className="text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 font-bold px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800/50">
                              Variante
                            </span>
                          )}
                        </div>
                        {item.codigo_barras && (
                          <div className="font-mono text-xs text-foreground-muted mt-0.5">
                            {item.codigo_barras}
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-foreground-muted text-xs whitespace-nowrap">
                        <span className="bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">{item.categoria}</span>
                      </td>
                      <td className="p-4 text-foreground-muted text-xs whitespace-nowrap font-medium">
                        {item.proveedor}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={`font-black text-sm ${item.stock_actual === 0 ? 'text-red-500' : 'text-amber-500'}`}>
                            {item.stock_actual}
                          </span>
                          <span className="text-xs text-foreground-muted">(Mín: {item.stock_minimo})</span>
                        </div>
                      </td>
                      <td className="p-4 text-foreground font-semibold whitespace-nowrap">
                        L. {item.precio_costo.toFixed(2)}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                          item.tasa_venta === 'Alta' 
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400' 
                            : item.tasa_venta === 'Media' 
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400' 
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {item.tasa_venta} ({item.ventas_mes}/mes)
                        </span>
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        <input 
                          type="number"
                          min="1"
                          value={item.sugerencia_pedir}
                          onChange={(e) => handleUpdateCantidad(item.id_key, parseInt(e.target.value) || 1)}
                          className="w-16 text-center font-black bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                          title="Puedes modificar manualmente la cantidad a pedir"
                        />
                      </td>
                      <td className="p-4 text-right whitespace-nowrap font-bold text-foreground">
                        L. {subtotalItem.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <button 
                          onClick={() => ignorarProductoLocal(item)} 
                          title="Ignorar y ocultar de pedidos (Stock Mínimo -1)"
                          className="text-xs text-rose-600 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-rose-200 dark:border-rose-900/40"
                        >
                          Ocultar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* BARRA FLOTANTE INFERIOR: TOTAL ESTIMADO E INVERSIÓN DINÁMICA */}
      {data.length > 0 && (
        <div className="sticky bottom-4 z-40 mt-6 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="bg-slate-900/95 dark:bg-slate-950/95 text-white backdrop-blur-md border border-slate-700/80 dark:border-slate-800 rounded-2xl p-4 md:px-6 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-4">
            {/* KPIs de la Selección */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-6 w-full md:w-auto">
              {/* Items Seleccionados */}
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                  <Package size={22} />
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Items Seleccionados</div>
                  <div className="text-lg font-black text-white">
                    {summary.totalItems} <span className="text-xs text-slate-400 font-medium">de {filteredData.length}</span>
                  </div>
                </div>
              </div>

              {/* Separador vertical */}
              <div className="hidden sm:block h-8 w-[1px] bg-slate-800" />

              {/* Total Unidades */}
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <ShoppingCart size={22} />
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Total Unidades</div>
                  <div className="text-lg font-black text-amber-400">
                    {summary.totalUnidades.toLocaleString()} <span className="text-xs text-slate-400 font-medium">unidades</span>
                  </div>
                </div>
              </div>

              {/* Separador vertical */}
              <div className="hidden sm:block h-8 w-[1px] bg-slate-800" />

              {/* Inversión Total Estimada */}
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <Coins size={22} />
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Inversión Estimada</div>
                  <div className="text-xl md:text-2xl font-black text-emerald-400">
                    L. {summary.inversionTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            </div>

            {/* Botones de Acción Inmediata en la Barra */}
            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <button 
                onClick={generarPDF} 
                disabled={summary.totalItems === 0} 
                className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-sm transition-all disabled:opacity-40 cursor-pointer shadow-md"
              >
                <FileText size={16} /> PDF
              </button>
              <button 
                onClick={enviarWhatsApp} 
                disabled={summary.totalItems === 0} 
                className="flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-sm transition-all disabled:opacity-40 cursor-pointer shadow-md shadow-emerald-500/20"
              >
                <Send size={16} /> WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
