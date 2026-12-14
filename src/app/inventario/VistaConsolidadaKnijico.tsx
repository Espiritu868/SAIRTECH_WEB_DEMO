"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Search, ShoppingCart, Download, RefreshCw, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Layers, Box, Tag, ArrowUpDown, Filter, Printer, FileSpreadsheet, Crown, GitMerge, Sparkles } from "lucide-react";
import { getResumenConsolidadoKnijico, ResumenModeloKnijico, autoAgruparPantallasHuerfanas } from "./modelos-knijico-actions";
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import GestionarPadreKnijicoModal from "./GestionarPadreKnijicoModal";

// Inicializar fuentes pdfmake
(pdfMake as any).vfs = pdfFonts && (pdfFonts as any).pdfMake ? (pdfFonts as any).pdfMake.vfs : pdfFonts;

export default function VistaConsolidadaKnijico({ storeId }: { storeId: number }) {
  const [modelos, setModelos] = useState<ResumenModeloKnijico[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoAgrupando, setAutoAgrupando] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMarca, setSelectedMarca] = useState("TODAS");
  const [selectedCalidad, setSelectedCalidad] = useState("TODAS");
  const [onlyBajoStock, setOnlyBajoStock] = useState(false);
  const [filtroTiendaGlobal, setFiltroTiendaGlobal] = useState<"esta" | "global">("esta");
  
  // Modal de Gestionar Padre
  const [isPadreModalOpen, setIsPadreModalOpen] = useState(false);
  const [selectedPantallaModal, setSelectedPantallaModal] = useState<any>(null);
  const [padreModalModo, setPadreModalModo] = useState<"reasignar" | "fusionar">("reasignar");
  const [padreModalId, setPadreModalId] = useState<number | null>(null);

  const handleOpenPadreModal = (pantalla: any = null, modo: "reasignar" | "fusionar" = "reasignar", idPadre: number | null = null) => {
    setSelectedPantallaModal(pantalla);
    setPadreModalModo(modo);
    setPadreModalId(idPadre);
    setIsPadreModalOpen(true);
  };
  
  // Modelos expandidos para ver el desglose de cajas
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  
  // Cantidades de pedido seleccionadas/personalizadas por el jefe
  const [orderQuantities, setOrderQuantities] = useState<Record<number, number>>({});

  const loadData = async () => {
    setLoading(true);
    const storeParam = filtroTiendaGlobal === "esta" ? storeId : undefined;
    const res = await getResumenConsolidadoKnijico(storeParam);
    if (res.success && res.data) {
      setModelos(res.data);
      // Inicializar sugerencias de pedido por defecto
      const initialOrders: Record<number, number> = {};
      res.data.forEach(m => {
        if (m.sugerencia_pedir > 0) {
          initialOrders[m.id_modelo_base] = m.sugerencia_pedir;
        }
      });
      setOrderQuantities(initialOrders);
    }
    setLoading(false);
  };

  const handleAutoAgrupar = async () => {
    setAutoAgrupando(true);
    try {
      const res = await autoAgruparPantallasHuerfanas();
      if (res.success) {
        alert(res.mensaje || "Auto-agrupación completada.");
        await loadData();
      } else {
        alert(res.error || "Error al auto-agrupar.");
      }
    } catch (e: any) {
      alert(e?.message || "Error al auto-agrupar.");
    } finally {
      setAutoAgrupando(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [storeId, filtroTiendaGlobal]);

  // Lista de marcas disponibles para los botones rápidos
  const marcasDisponibles = useMemo(() => {
    const list = Array.from(new Set(modelos.map(m => m.marca).filter(Boolean)));
    list.sort();
    return ["TODAS", ...list];
  }, [modelos]);

  // Calidades disponibles
  const calidadesDisponibles = useMemo(() => {
    const list = Array.from(new Set(modelos.map(m => m.calidad).filter(Boolean)));
    list.sort();
    return ["TODAS", ...list];
  }, [modelos]);

  // Filtrado reactivo de modelos
  const filteredModelos = useMemo(() => {
    return modelos.filter(m => {
      // Filtro de marca
      if (selectedMarca !== "TODAS" && m.marca.toUpperCase() !== selectedMarca.toUpperCase()) {
        return false;
      }
      // Filtro de calidad
      if (selectedCalidad !== "TODAS" && m.calidad.toUpperCase() !== selectedCalidad.toUpperCase()) {
        return false;
      }
      // Filtro de bajo stock
      if (onlyBajoStock && (orderQuantities[m.id_modelo_base] || 0) <= 0 && m.stock_total > m.stock_minimo_alerta) {
        return false;
      }
      // Búsqueda de texto
      if (searchTerm.trim()) {
        const searchWords = searchTerm.trim().toUpperCase().split(/\s+/);
        const target = `${m.nombre_oficial} ${m.marca} ${m.calidad}`.toUpperCase();
        return searchWords.every(word => target.includes(word));
      }
      return true;
    });
  }, [modelos, selectedMarca, selectedCalidad, onlyBajoStock, searchTerm, orderQuantities]);

  // Métricas calculadas para la cabecera
  const stats = useMemo(() => {
    let totalStock = 0;
    let modelosAgotados = 0;
    let modelosBajoStock = 0;
    let totalUnidadesPedir = 0;
    let modelosEnPedido = 0;

    modelos.forEach(m => {
      totalStock += m.stock_total;
      if (m.stock_total === 0) modelosAgotados++;
      else if (m.stock_total <= m.stock_minimo_alerta) modelosBajoStock++;

      const qty = orderQuantities[m.id_modelo_base] || 0;
      if (qty > 0) {
        totalUnidadesPedir += qty;
        modelosEnPedido++;
      }
    });

    return { totalStock, modelosAgotados, modelosBajoStock, totalUnidadesPedir, modelosEnPedido };
  }, [modelos, orderQuantities]);

  const toggleExpand = (id: number) => {
    setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const updateQuantity = (id: number, delta: number) => {
    setOrderQuantities(prev => {
      const current = prev[id] || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [id]: next };
    });
  };

  const setDirectQuantity = (id: number, val: string) => {
    const num = parseInt(val, 10);
    setOrderQuantities(prev => ({
      ...prev,
      [id]: isNaN(num) || num < 0 ? 0 : num
    }));
  };

  // Exportar pedido a Excel nativo (.xls enriquecido con formato de tabla y columnas reales)
  const exportarExcel = () => {
    const itemsParaPedir = modelos
      .filter(m => (orderQuantities[m.id_modelo_base] || 0) > 0)
      .map(m => {
        const ubicaciones = m.desglose
          .map(d => `${d.lote_nombre} C#${d.numero_caja} (${d.stock > 0 ? `${d.stock}u` : d.eliminado ? 'Agotada en caja' : '0u'})`)
          .join(" | ");

        return {
          marca: m.marca,
          modelo: m.nombre_oficial,
          calidad: m.calidad,
          stock_actual: m.stock_total,
          ventas_30d: m.ventas_30dias,
          cantidad_pedir: orderQuantities[m.id_modelo_base] || 0,
          ubicaciones: ubicaciones || "Sin stock físico actual"
        };
      });

    if (itemsParaPedir.length === 0) {
      alert("No hay pantallas con cantidad a pedir asignada. Ingrese cantidades en la columna 'Sugerencia a Pedir'.");
      return;
    }

    const fechaHoy = new Date().toLocaleDateString('es-HN', { year: 'numeric', month: 'long', day: 'numeric' });
    const totalModelos = itemsParaPedir.length;
    const totalPiezas = itemsParaPedir.reduce((acc, curr) => acc + curr.cantidad_pedir, 0);

    const htmlContent = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>Orden de Pedido Knijico</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; }
          .title { font-size: 16pt; font-weight: bold; color: #ea580c; text-align: left; }
          .subtitle { font-size: 10pt; color: #64748b; text-align: left; }
          .card-kpi { background-color: #f1f5f9; border: 1px solid #cbd5e1; font-size: 11pt; font-weight: bold; padding: 8px 12px; }
          th { background-color: #0f172a; color: #ffffff; font-weight: bold; font-size: 10.5pt; text-align: center; border: 1px solid #334155; padding: 10px 8px; vertical-align: middle; }
          td { border: 1px solid #cbd5e1; padding: 8px 10px; font-size: 10pt; vertical-align: middle; }
          .center { text-align: center; }
          .bold { font-weight: bold; }
          .marca { font-weight: bold; color: #1e293b; text-align: center; }
          .modelo { font-weight: bold; color: #0f172a; font-size: 10.5pt; }
          .calidad { text-align: center; color: #334155; font-style: italic; }
          .agotado { color: #dc2626; font-weight: bold; text-align: center; background-color: #fef2f2; }
          .stock-ok { color: #16a34a; font-weight: bold; text-align: center; }
          .cant-pedir { background-color: #ffedd5; color: #c2410c; font-weight: bold; text-align: center; font-size: 12pt; border: 2px solid #ea580c; }
          .zebra { background-color: #f8fafc; }
          .total-row { background-color: #0f172a; color: #ffffff; font-weight: bold; font-size: 11pt; border: 1px solid #0f172a; }
        </style>
      </head>
      <body>
        <table>
          <tr>
            <td colspan="8" class="title" style="border:none;">SAIRTECH - ORDEN DE COMPRA DE PANTALLAS KNIJICO</td>
          </tr>
          <tr>
            <td colspan="8" class="subtitle" style="border:none;">Emisión: ${fechaHoy} | Catálogo Maestro Centralizado</td>
          </tr>
          <tr><td colspan="8" style="border:none;"></td></tr>
          <tr>
            <td colspan="3" class="card-kpi">TOTAL MODELOS DISTINTOS: ${totalModelos}</td>
            <td colspan="5" class="card-kpi" style="color: #c2410c;">TOTAL UNIDADES A PEDIR: ${totalPiezas} PIEZAS</td>
          </tr>
          <tr><td colspan="8" style="border:none;"></td></tr>
          <thead>
            <tr>
              <th style="width: 45px;">#</th>
              <th style="width: 100px;">MARCA</th>
              <th style="width: 340px;">MODELO OFICIAL (MAESTRO)</th>
              <th style="width: 110px;">CALIDAD</th>
              <th style="width: 90px;">STOCK ACTUAL</th>
              <th style="width: 100px;">VENTAS (30D)</th>
              <th style="width: 130px; background-color: #ea580c; border: 1px solid #c2410c;">CANTIDAD A PEDIR</th>
              <th style="width: 280px;">UBICACIÓN FÍSICA EN CAJAS</th>
            </tr>
          </thead>
          <tbody>
            ${itemsParaPedir.map((item, idx) => `
              <tr class="${idx % 2 === 1 ? 'zebra' : ''}">
                <td class="center" style="color: #64748b;">${idx + 1}</td>
                <td class="marca">${item.marca}</td>
                <td class="modelo">${item.modelo}</td>
                <td class="calidad">${item.calidad}</td>
                <td class="${item.stock_actual === 0 ? 'agotado' : 'stock-ok'}">
                  ${item.stock_actual === 0 ? '0 (AGOTADO)' : `${item.stock_actual} uds`}
                </td>
                <td class="center bold">${item.ventas_30d}</td>
                <td class="cant-pedir">${item.cantidad_pedir}</td>
                <td style="color: #475569; font-size: 9.5pt;">${item.ubicaciones}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="6" class="total-row" style="text-align: right; padding-right: 15px;">TOTAL GENERAL UNIDADES:</td>
              <td class="total-row" style="text-align: center; color: #fdba74; font-size: 13pt; background-color: #1e293b;">${totalPiezas}</td>
              <td class="total-row"></td>
            </tr>
          </tfoot>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([htmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Orden_Pedido_Knijico_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportar pedido a PDF formal con pdfMake estilizado
  const exportarPDF = () => {
    const itemsParaPedir = modelos
      .filter(m => (orderQuantities[m.id_modelo_base] || 0) > 0)
      .map((m, idx) => {
        const qty = orderQuantities[m.id_modelo_base] || 0;
        const ubicacionCorta = m.desglose
          .map(d => `L${d.lote_nombre.replace(/Lote\s*/i, '')} C${d.numero_caja} (${d.stock > 0 ? d.stock : d.eliminado ? 'Agot.' : '0'})`)
          .join(", ") || "-";

        return [
          { text: (idx + 1).toString(), alignment: 'center', fontSize: 8, color: '#64748b' },
          { text: m.marca, alignment: 'center', fontSize: 8.5, bold: true, color: '#334155' },
          { text: m.nombre_oficial, fontSize: 8.5, bold: true, color: '#0f172a' },
          { text: m.calidad, alignment: 'center', fontSize: 8, color: '#475569', italics: true },
          { 
            text: m.stock_total === 0 ? "0 (Agotado)" : m.stock_total.toString(), 
            alignment: 'center', 
            fontSize: 8.5, 
            bold: true,
            color: m.stock_total === 0 ? '#dc2626' : '#16a34a' 
          },
          { text: m.ventas_30dias.toString(), alignment: 'center', fontSize: 8.5, color: '#334155' },
          { 
            text: qty.toString(), 
            alignment: 'center', 
            fontSize: 10, 
            bold: true, 
            fillColor: '#ffedd5',
            color: '#c2410c' 
          },
          { text: ubicacionCorta, fontSize: 7.5, color: '#64748b' }
        ];
      });

    if (itemsParaPedir.length === 0) {
      alert("No hay pantallas con cantidad a pedir asignada. Ingrese cantidades en la columna 'Sugerencia a Pedir'.");
      return;
    }

    const totalPiezas = itemsParaPedir.reduce((acc, curr) => acc + Number((curr[6] as any).text), 0);
    const fechaHoy = new Date().toLocaleDateString('es-HN', { year: 'numeric', month: 'long', day: 'numeric' });

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [25, 30, 25, 40],
      header: (currentPage: number, pageCount: number) => {
        return {
          columns: [
            { text: "SAIRTECH OS • ORDEN DE COMPRA DE PANTALLAS KNIJICO", fontSize: 7.5, color: '#94a3b8', margin: [25, 12, 0, 0] },
            { text: `Página ${currentPage} de ${pageCount}`, alignment: 'right', fontSize: 7.5, color: '#94a3b8', margin: [0, 12, 25, 0] }
          ]
        };
      },
      content: [
        {
          columns: [
            {
              width: '*',
              stack: [
                { text: "ORDEN DE PEDIDO - PANTALLAS KNIJICO", fontSize: 15, bold: true, color: '#ea580c' },
                { text: "Catálogo Maestro Consolidado para Proveedores", fontSize: 9, color: '#475569', margin: [0, 2, 0, 0] },
                { text: `Fecha de Emisión: ${fechaHoy}`, fontSize: 8.5, color: '#64748b', margin: [0, 2, 0, 0] }
              ]
            },
            {
              width: 190,
              stack: [
                {
                  table: {
                    widths: ['*', '*'],
                    body: [
                      [
                        { text: "MODELOS A PEDIR:", fontSize: 8, bold: true, color: '#64748b', alignment: 'right' },
                        { text: itemsParaPedir.length.toString(), fontSize: 9, bold: true, color: '#0f172a', alignment: 'center' }
                      ],
                      [
                        { text: "TOTAL PIEZAS:", fontSize: 8, bold: true, color: '#ea580c', alignment: 'right' },
                        { text: `${totalPiezas} uds`, fontSize: 11, bold: true, color: '#ea580c', alignment: 'center' }
                      ]
                    ]
                  },
                  layout: 'noBorders'
                }
              ]
            }
          ]
        },
        { text: "", margin: [0, 8] },

        {
          table: {
            headerRows: 1,
            widths: [16, 52, '*', 48, 40, 36, 44, 60],
            body: [
              [
                { text: "#", style: "tableHeader", alignment: 'center' },
                { text: "MARCA", style: "tableHeader", alignment: 'center' },
                { text: "MODELO OFICIAL", style: "tableHeader" },
                { text: "CALIDAD", style: "tableHeader", alignment: 'center' },
                { text: "STOCK", style: "tableHeader", alignment: 'center' },
                { text: "V30D", style: "tableHeader", alignment: 'center' },
                { text: "A PEDIR", style: "tableHeaderHighlight", alignment: 'center' },
                { text: "UBICACIÓN", style: "tableHeader", alignment: 'center' }
              ],
              ...itemsParaPedir
            ]
          },
          layout: {
            fillColor: (rowIndex: number) => {
              if (rowIndex === 0) return null;
              return rowIndex % 2 === 0 ? '#f8fafc' : null;
            },
            hLineWidth: (i: number, node: any) => (i === 0 || i === 1 || i === node.table.body.length) ? 1 : 0.5,
            vLineWidth: () => 0,
            hLineColor: (i: number) => (i === 1) ? '#ea580c' : '#e2e8f0',
            paddingTop: () => 4,
            paddingBottom: () => 4
          }
        },

        { text: "", margin: [0, 15] },

        {
          keepWithHeaderRows: true,
          columns: [
            {
              width: '*',
              stack: [
                { text: "Observaciones / Instrucciones para Proveedor:", fontSize: 8.5, bold: true, color: '#334155' },
                { text: "• Empacar cada pantalla protegida con su etiqueta de modelo y calidad correspondiente.\n• Confirmar disponibilidad y fecha estimada de entrega antes de despachar.", fontSize: 7.5, color: '#64748b', margin: [0, 3, 0, 0] }
              ]
            },
            {
              width: 170,
              stack: [
                { text: "Firma / Aprobado por:", fontSize: 8.5, bold: true, color: '#334155', alignment: 'center' },
                { text: "", margin: [0, 20] },
                { text: "____________________________________", fontSize: 8, color: '#94a3b8', alignment: 'center' },
                { text: "Encargado de Compras", fontSize: 7.5, color: '#64748b', alignment: 'center', margin: [0, 2, 0, 0] }
              ]
            }
          ]
        }
      ],
      styles: {
        tableHeader: { bold: true, fontSize: 8.5, color: '#ffffff', fillColor: '#0f172a' },
        tableHeaderHighlight: { bold: true, fontSize: 8.5, color: '#ffffff', fillColor: '#ea580c' }
      },
      defaultStyle: { font: 'Roboto' }
    };

    pdfMake.createPdf(docDefinition).download(`Orden_Pedido_Knijico_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* TARJETAS DE MÉTRICAS RÁPIDAS PARA EL JEFE */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-[var(--surface-border)] bg-gradient-to-br from-slate-900/60 to-slate-950/60 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
            <Layers size={24} />
          </div>
          <div>
            <p className="text-xs text-foreground-muted uppercase font-bold">Modelos Únicos</p>
            <p className="text-2xl font-black text-foreground">{modelos.length}</p>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-[var(--surface-border)] bg-gradient-to-br from-slate-900/60 to-slate-950/60 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
            <Box size={24} />
          </div>
          <div>
            <p className="text-xs text-foreground-muted uppercase font-bold">Stock Consolidado</p>
            <p className="text-2xl font-black text-emerald-400">{stats.totalStock} <span className="text-xs text-foreground-muted">uds</span></p>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-[var(--surface-border)] bg-gradient-to-br from-slate-900/60 to-slate-950/60 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-xs text-foreground-muted uppercase font-bold">Agotadas / Críticas</p>
            <p className="text-2xl font-black text-rose-400">
              {stats.modelosAgotados} <span className="text-xs text-foreground-muted font-normal">({stats.modelosBajoStock} bajas)</span>
            </p>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-950/30 to-amber-950/20 flex items-center gap-3 shadow-lg shadow-orange-950/20">
          <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center">
            <ShoppingCart size={24} />
          </div>
          <div>
            <p className="text-xs text-orange-400 uppercase font-black">Total a Pedir</p>
            <p className="text-2xl font-black text-orange-400">
              {stats.totalUnidadesPedir} <span className="text-xs text-orange-300 font-normal">uds ({stats.modelosEnPedido} mod.)</span>
            </p>
          </div>
        </div>
      </div>

      {/* BARRA DE ACCIÓN Y HERRAMIENTAS */}
      <div className="glass-panel p-5 rounded-2xl border border-[var(--surface-border)] space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
          
          {/* Buscador inteligente */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-3 text-foreground-muted" size={18} />
            <input 
              type="text" 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar modelo oficial (ej: A21S, OLED, NOTE 11)..."
              className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl pl-10 pr-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-orange-500 shadow-inner"
            />
          </div>

          {/* Opciones y Exportaciones */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Toggle esta tienda vs global */}
            <div className="flex bg-slate-800/60 p-1 rounded-xl border border-slate-700 text-xs font-bold">
              <button 
                onClick={() => setFiltroTiendaGlobal("esta")}
                className={`px-3 py-1.5 rounded-lg transition-all ${filtroTiendaGlobal === "esta" ? "bg-orange-600 text-white" : "text-slate-400 hover:text-white"}`}
              >
                Esta Sucursal
              </button>
              <button 
                onClick={() => setFiltroTiendaGlobal("global")}
                className={`px-3 py-1.5 rounded-lg transition-all ${filtroTiendaGlobal === "global" ? "bg-orange-600 text-white" : "text-slate-400 hover:text-white"}`}
              >
                Global (Todas)
              </button>
            </div>

            <button 
              onClick={() => handleOpenPadreModal(null, "fusionar")}
              className="flex items-center gap-1.5 bg-gradient-to-r from-amber-600/20 to-orange-600/20 hover:from-amber-600/30 hover:to-orange-600/30 text-amber-400 border border-amber-500/30 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm"
              title="Fusionar dos modelos padres similares (Merge)"
            >
              <GitMerge size={15} /> Fusionar Padres
            </button>

            <button 
              onClick={handleAutoAgrupar}
              disabled={autoAgrupando}
              className="flex items-center gap-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50"
              title="Escanear y vincular automáticamente cualquier pantalla huérfana a su Producto Padre"
            >
              <Sparkles size={15} className={autoAgrupando ? "animate-spin" : ""} />
              {autoAgrupando ? "Agrupando..." : "Auto-Agrupar"}
            </button>

            <button 
              onClick={() => setOnlyBajoStock(!onlyBajoStock)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                onlyBajoStock 
                  ? "bg-rose-500/20 border-rose-500/40 text-rose-400" 
                  : "bg-slate-800/40 border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Filter size={14} />
              {onlyBajoStock ? "Viendo: Solo Necesitan Pedido" : "Filtrar: Stock Bajo"}
            </button>

            <button 
              onClick={exportarExcel}
              className="flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm"
              title="Descargar orden de compra formateada para Excel"
            >
              <FileSpreadsheet size={16} /> Excel (.xls)
            </button>

            <button 
              onClick={exportarPDF}
              className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-lg shadow-orange-600/25"
            >
              <Download size={16} /> Descargar Orden PDF
            </button>

            <button 
              onClick={loadData}
              className="p-2 text-foreground-muted hover:text-foreground hover:bg-slate-800/50 rounded-xl transition-colors"
              title="Recargar datos"
            >
              <RefreshCw size={18} className={loading ? "animate-spin text-orange-500" : ""} />
            </button>
          </div>
        </div>

        {/* Píldoras de marcas para filtrado instantáneo */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <span className="text-[11px] font-bold text-foreground-muted uppercase mr-1">Marca:</span>
          {marcasDisponibles.map(m => (
            <button
              key={m}
              onClick={() => setSelectedMarca(m)}
              className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                selectedMarca === m 
                  ? "bg-orange-600 text-white shadow-md shadow-orange-600/20" 
                  : "bg-slate-800/40 text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* TABLA CONSOLIDADA */}
      <div className="glass-panel rounded-2xl border border-[var(--surface-border)] overflow-hidden shadow-xl bg-background">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-foreground-muted uppercase text-[11px] font-black tracking-wider border-b border-[var(--surface-border)]">
              <tr>
                <th className="py-3.5 px-4 w-10"></th>
                <th className="py-3.5 px-4">Modelo Oficial (Maestro)</th>
                <th className="py-3.5 px-4 text-center">Marca</th>
                <th className="py-3.5 px-4 text-center">Calidad</th>
                <th className="py-3.5 px-4 text-center">Stock Total</th>
                <th className="py-3.5 px-4 text-center">Ventas (30d)</th>
                <th className="py-3.5 px-4 text-center bg-orange-500/10 text-orange-400">Sugerencia a Pedir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--surface-border)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-foreground-muted">
                    <RefreshCw className="animate-spin inline-block mr-2 text-orange-500" size={20} />
                    Consolidando inventario y lotes...
                  </td>
                </tr>
              ) : filteredModelos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-foreground-muted">
                    No se encontraron modelos con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredModelos.map(m => {
                  const isExpanded = !!expandedIds[m.id_modelo_base];
                  const qtyPedido = orderQuantities[m.id_modelo_base] || 0;
                  const stock = m.stock_total;

                  return (
                    <React.Fragment key={m.id_modelo_base}>
                      <tr className={`hover:bg-slate-800/30 transition-colors ${qtyPedido > 0 ? "bg-orange-500/[0.02]" : ""}`}>
                        {/* Botón desplegar cajas */}
                        <td className="py-3.5 px-4 text-center">
                          {m.desglose.length > 0 && (
                            <button 
                              onClick={() => toggleExpand(m.id_modelo_base)}
                              className="text-foreground-muted hover:text-orange-400 transition-colors p-1"
                              title="Ver Lotes y Cajas Físicas"
                            >
                              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                          )}
                        </td>

                        {/* Nombre del modelo */}
                        <td className="py-3.5 px-4 font-bold text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{m.nombre_oficial}</span>
                            {m.desglose.length > 1 && (
                              <span className="text-[10px] bg-slate-800 text-slate-300 font-bold px-1.5 py-0.5 rounded-md" title={`Repartido en ${m.desglose.length} lotes/cajas`}>
                                {m.desglose.length} lotes
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenPadreModal(null, "fusionar", m.id_modelo_base)}
                              className="text-slate-500 hover:text-orange-400 p-1 rounded transition-colors"
                              title="Fusionar este modelo padre con otro"
                            >
                              <GitMerge size={13} />
                            </button>
                          </div>
                        </td>

                        {/* Marca */}
                        <td className="py-3.5 px-4 text-center">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                            {m.marca}
                          </span>
                        </td>

                        {/* Calidad */}
                        <td className="py-3.5 px-4 text-center">
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                            m.calidad.includes("OLED") 
                              ? "bg-purple-500/10 text-purple-400 border border-purple-500/20" 
                              : m.calidad.includes("Incell")
                              ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                              : "bg-slate-700/40 text-slate-300"
                          }`}>
                            {m.calidad}
                          </span>
                        </td>

                        {/* Stock Consolidado */}
                        <td className="py-3.5 px-4 text-center">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black ${
                            stock === 0 
                              ? "bg-rose-500/15 text-rose-500 border border-rose-500/30" 
                              : stock <= m.stock_minimo_alerta
                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                              : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                          }`}>
                            {stock} {stock === 0 ? "Agotado" : "uds"}
                          </span>
                        </td>

                        {/* Ventas en 30 días */}
                        <td className="py-3.5 px-4 text-center font-bold text-slate-300">
                          {m.ventas_30dias > 0 ? (
                            <span className="text-emerald-400">{m.ventas_30dias}</span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>

                        {/* Cantidad a Pedir (Editable por el jefe) */}
                        <td className="py-3.5 px-4 text-center bg-orange-500/[0.04]">
                          <div className="inline-flex items-center gap-1.5">
                            <button 
                              onClick={() => updateQuantity(m.id_modelo_base, -1)}
                              disabled={qtyPedido <= 0}
                              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white font-black flex items-center justify-center transition-colors"
                            >
                              -
                            </button>
                            <input 
                              type="number" 
                              min="0"
                              value={qtyPedido}
                              onChange={e => setDirectQuantity(m.id_modelo_base, e.target.value)}
                              className={`w-14 py-1 text-center font-black rounded-lg border text-sm outline-none transition-colors ${
                                qtyPedido > 0 
                                  ? "bg-orange-500/20 border-orange-500/50 text-orange-400 ring-1 ring-orange-500/40" 
                                  : "bg-slate-900 border-slate-700 text-slate-400"
                              }`}
                            />
                            <button 
                              onClick={() => updateQuantity(m.id_modelo_base, 1)}
                              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-black flex items-center justify-center transition-colors"
                            >
                              +
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* DESGLOSE DESPLEGABLE DE LOTES Y CAJAS */}
                      {isExpanded && (
                        <tr className="bg-slate-950/60 border-t border-b border-orange-500/20">
                          <td colSpan={7} className="p-4 pl-8 md:pl-12">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-bold text-orange-400 flex items-center gap-1.5 uppercase tracking-wider">
                                  <Box size={14} /> Desglose Detallado por Lotes, Cajas y Códigos ({m.nombre_oficial}):
                                </p>
                                <span className="text-[11px] text-foreground-muted">
                                  {m.desglose.length} registro(s) físico(s)
                                </span>
                              </div>

                              {m.desglose.length === 0 ? (
                                <p className="text-xs text-foreground-muted bg-slate-900/50 p-3 rounded-lg border border-slate-800">
                                  No hay stock físico registrado en ninguna caja actualmente.
                                </p>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                  {m.desglose.map((d, idx) => (
                                    <div 
                                      key={idx} 
                                      className="bg-slate-900/95 border border-slate-800 hover:border-orange-500/40 rounded-xl p-3.5 flex flex-col justify-between gap-3 shadow-md transition-all"
                                    >
                                      <div>
                                        {/* Nombre original del producto registrado y badge de stock */}
                                        <div className="flex items-start justify-between gap-2 mb-2">
                                          <div>
                                            <p className="text-xs font-bold text-slate-100 leading-snug">
                                              {d.nombre_pantalla}
                                            </p>
                                            <p className="text-[10px] text-foreground-muted mt-0.5">
                                              ID Pantalla: #{d.id_pantalla}
                                            </p>
                                          </div>
                                          <span className={`text-xs font-black px-2.5 py-1 rounded-lg shrink-0 ${
                                            d.stock > 0 
                                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" 
                                              : d.eliminado
                                                ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                                : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                          }`}>
                                            {d.stock > 0 
                                              ? `${d.stock} ${d.stock === 1 ? "ud" : "uds"}` 
                                              : d.eliminado 
                                                ? "0 uds (Agotada en caja)" 
                                                : "0 uds (Agotada)"}
                                          </span>
                                        </div>

                                        {/* Píldoras con Código de Barras, Lote, Caja y Tienda */}
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 flex items-center gap-1" title="Código de barras">
                                            <Tag size={11} className="text-amber-400" />
                                            {d.codigo_barras || "SIN CÓDIGO"}
                                          </span>
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-400 border border-orange-500/20">
                                            📦 {d.lote_nombre}
                                          </span>
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-400 border border-blue-500/20">
                                            Caja #{d.numero_caja}
                                          </span>
                                          {d.tienda_nombre && (
                                            <span className="text-[10px] font-medium text-slate-300 bg-slate-800 px-2 py-0.5 rounded-md border border-slate-700/60">
                                              🏪 {d.tienda_nombre}
                                            </span>
                                          )}
                                          {d.eliminado && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/20">
                                              Historial / Caja Vacía
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Precios de este lote / pantalla */}
                                      <div className="grid grid-cols-3 gap-1 pt-2.5 border-t border-slate-800/80 text-center bg-slate-950/40 rounded-lg p-1.5">
                                        <div>
                                          <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">Costo</span>
                                          <span className="text-xs font-bold text-slate-200">L. {d.precio_compra.toFixed(2)}</span>
                                        </div>
                                        <div>
                                          <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">Cliente</span>
                                          <span className="text-xs font-bold text-emerald-400">L. {d.precio_cliente.toFixed(2)}</span>
                                        </div>
                                        <div>
                                          <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">Técnico</span>
                                          <span className="text-xs font-bold text-cyan-400">L. {d.precio_tecnico.toFixed(2)}</span>
                                        </div>
                                      </div>

                                      {/* Acción para reasignar o cambiar padre */}
                                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                                        <span className="text-[10px] text-slate-400 font-mono">ID #{d.id_pantalla}</span>
                                        <button 
                                          type="button"
                                          onClick={() => handleOpenPadreModal({
                                            id_pantalla: d.id_pantalla,
                                            modelo_equipo: d.nombre_pantalla,
                                            lote_nombre: d.lote_nombre,
                                            numero_caja: d.numero_caja,
                                            id_modelo_base: m.id_modelo_base,
                                            modelo_base_nombre: m.nombre_oficial
                                          }, "reasignar")}
                                          className="text-[11px] font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1 hover:underline transition-all"
                                        >
                                          <Crown size={12} /> Cambiar Padre
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL GESTIONAR PRODUCTO PADRE (JERARQUÍA / FUSIÓN) */}
      <GestionarPadreKnijicoModal
        isOpen={isPadreModalOpen}
        onClose={() => setIsPadreModalOpen(false)}
        onSuccess={async () => {
          await loadData();
        }}
        pantalla={selectedPantallaModal}
        modoInicial={padreModalModo}
        idPadreInicial={padreModalId}
      />

    </div>
  );
}

