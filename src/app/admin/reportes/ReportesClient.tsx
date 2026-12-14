"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useStore } from '@/context/StoreContext';
import { getReportesStats, getDiasActivos } from './actions';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, 
  AreaChart, Area, PieChart, Pie, Cell, Legend 
} from 'recharts';
import { FileText, TrendingUp, TrendingDown, DollarSign, Package, Calendar, RefreshCw, BarChart3 as BarChartIcon, BookOpen, ChevronLeft, ChevronRight, ChevronDown, Filter, Layers } from 'lucide-react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import Link from 'next/link';

export default function ReportesClient() {
  const { activeStoreId } = useStore();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  
  const [modoFiltro, setModoFiltro] = useState<'libro' | 'rango'>('libro');
  const [diasActivos, setDiasActivos] = useState<string[]>([]);
  const [indiceDia, setIndiceDia] = useState(0);
  const [expandedSales, setExpandedSales] = useState<Record<string, boolean>>({});

  const toggleSaleExpand = (groupKey: string) => {
    setExpandedSales(prev => ({
      ...prev,
      [groupKey]: !prev[groupKey]
    }));
  };

  // Agrupar filas del Libro Diario por recibo/venta (manteniendo abonos independientes)
  const groupedLibroDiario = useMemo(() => {
    const rawList: any[] = stats?.libroDiario || [];
    if (rawList.length === 0) return [];

    const groupsMap = new Map<string, {
      groupKey: string;
      id_venta: number;
      hora: string;
      isAbono: boolean;
      isAnulada: boolean;
      items: any[];
    }>();

    for (const item of rawList) {
      const isAbono = String(item.id || '').startsWith('abono-');
      const groupKey = (!isAbono && item.id_venta && Number(item.id_venta) > 0)
        ? `venta-${item.id_venta}`
        : `single-${item.id}`;

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          groupKey,
          id_venta: Number(item.id_venta || 0),
          hora: item.hora || 'N/A',
          isAbono,
          isAnulada: Boolean(item.isAnulada),
          items: [item]
        });
      } else {
        const g = groupsMap.get(groupKey)!;
        g.items.push(item);
        if (!item.isAnulada) g.isAnulada = false;
      }
    }

    return Array.from(groupsMap.values()).map(g => {
      const totalCantidad = g.items.reduce((acc, i) => acc + Number(i.cantidad || 0), 0);
      const totalIngreso = g.items.reduce((acc, i) => acc + Number(i.ingreso || 0), 0);
      const totalGanancia = g.items.reduce((acc, i) => acc + Number(i.ganancia || 0), 0);

      // Determinar el ítem principal para el título (priorizando servicio de Taller o producto con mayor cobro sobre insumos/regalías)
      const mainCandidates = g.items.filter(i => {
        const pUpper = String(i.producto || '').toUpperCase();
        return !pUpper.includes('[INSUMO') && !pUpper.includes('REGALÍA') && !pUpper.includes('REGALIA');
      });

      const primaryItem = (mainCandidates.length > 0 ? mainCandidates : g.items).reduce((best, cur) => {
        const curUpper = String(cur.producto || '').toUpperCase();
        const bestUpper = String(best.producto || '').toUpperCase();
        if (curUpper.includes('[TALLER]') && !bestUpper.includes('[TALLER]')) return cur;
        if (Number(cur.ingreso || 0) > Number(best.ingreso || 0)) return cur;
        return best;
      }, (mainCandidates.length > 0 ? mainCandidates[0] : g.items[0]));

      const insumosCount = g.items.filter(i => String(i.producto || '').toUpperCase().includes('[INSUMO')).length;

      return {
        ...g,
        tituloPrincipal: primaryItem?.producto || 'Venta',
        cantidadPrincipal: primaryItem?.cantidad || totalCantidad,
        totalCantidad,
        totalIngreso,
        totalGanancia,
        insumosCount,
        hasBreakdown: g.items.length > 1
      };
    });
  }, [stats?.libroDiario]);

  // Rango de fechas por defecto
  const [dateRange, setDateRange] = useState({
    start: startOfMonth(new Date()).toISOString().split('T')[0],
    end: endOfMonth(new Date()).toISOString().split('T')[0]
  });

  const activeStoreName = 'Sucursal Seleccionada';

  const loadData = async () => {
    if (!activeStoreId) return;
    setLoading(true);
    const res = await getReportesStats(
      dateRange.start, 
      dateRange.end, 
      activeStoreId
    );
    if (res.success) setStats(res.data);
    else alert(res.error);
    setLoading(false);
  };

  useEffect(() => {
    const fetchDias = async () => {
      if (!activeStoreId) return;
      const res = await getDiasActivos(activeStoreId);
      if (res.success && res.data && res.data.length > 0) {
        setDiasActivos(res.data as string[]);
        setIndiceDia(0); // Día más reciente (índice 0)
      }
    };
    fetchDias();
  }, [activeStoreId]);

  // Sincronizar dateRange con el índice de día en modo libro
  useEffect(() => {
    if (modoFiltro === 'libro' && diasActivos.length > 0) {
      const selectedDay = diasActivos[indiceDia];
      setDateRange({ start: selectedDay, end: selectedDay });
    }
  }, [indiceDia, modoFiltro, diasActivos]);

  useEffect(() => {
    loadData();
  }, [activeStoreId, dateRange]);

  if (!activeStoreId) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] animate-in fade-in zoom-in duration-500">
        <div className="w-24 h-24 bg-primary/20 rounded-full flex items-center justify-center mb-6">
          <BarChart3 size={48} className="text-primary" />
        </div>
        <h2 className="text-3xl font-bold text-foreground mb-3">Ninguna Tienda Seleccionada</h2>
        <p className="text-foreground-muted max-w-md text-center">Selecciona una sucursal para ver sus analíticas.</p>
      </div>
    );
  }

  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];
  const pieData = stats ? [
    { name: 'Efectivo', value: stats.pagosEfectivo },
    { name: 'Tarjeta', value: stats.pagosTarjeta },
    { name: 'Transferencia', value: stats.pagosTransf }
  ].filter(d => d.value > 0) : [];

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-500">
      
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 glass-panel p-6 rounded-2xl border-t border-blue-500/20">
        <div>
          <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400 mb-2">
            Inteligencia de Negocios
          </h1>
          <p className="text-foreground-muted flex items-center gap-2">
            <BarChart3 size={16} /> Analíticas Financieras - {activeStoreName}
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4">
          {modoFiltro === 'libro' ? (
            <div className="flex items-center space-x-1 bg-background/50 border border-[var(--surface-border)] rounded-lg p-1 min-w-[240px] justify-between">
              <button 
                onClick={() => setIndiceDia(Math.min(diasActivos.length - 1, indiceDia + 1))}
                disabled={indiceDia >= diasActivos.length - 1}
                className="p-2 hover:bg-white/10 rounded disabled:opacity-30 transition-colors"
                title="Día Anterior"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="font-bold text-sm text-foreground flex items-center gap-2">
                <BookOpen size={16} className="text-blue-400" />
                {diasActivos[indiceDia] ? format(new Date(diasActivos[indiceDia] + 'T12:00:00'), 'dd MMM yyyy', { locale: es }) : 'Cargando...'}
              </div>
              <button 
                onClick={() => setIndiceDia(Math.max(0, indiceDia - 1))}
                disabled={indiceDia <= 0}
                className="p-2 hover:bg-white/10 rounded disabled:opacity-30 transition-colors"
                title="Día Siguiente"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-2 bg-background/50 border border-[var(--surface-border)] rounded-lg p-1">
              <input 
                type="date" 
                value={dateRange.start} 
                onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
                className="bg-transparent text-sm text-foreground px-2 py-1 outline-none focus:ring-2 focus:ring-primary rounded"
              />
              <span className="text-foreground-muted">-</span>
              <input 
                type="date" 
                value={dateRange.end} 
                onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
                className="bg-transparent text-sm text-foreground px-2 py-1 outline-none focus:ring-2 focus:ring-primary rounded"
              />
            </div>
          )}

          <button 
            onClick={() => {
              if (modoFiltro === 'libro') {
                setModoFiltro('rango');
                setDateRange({
                  start: startOfMonth(new Date()).toISOString().split('T')[0],
                  end: endOfMonth(new Date()).toISOString().split('T')[0]
                });
              } else {
                setModoFiltro('libro');
              }
            }}
            className={`p-2.5 rounded-lg transition-colors flex items-center gap-2 ${modoFiltro === 'libro' ? 'bg-background/50 border border-[var(--surface-border)] text-foreground-muted hover:bg-white/10' : 'bg-emerald-600 text-white hover:bg-emerald-500'}`}
            title="Cambiar modo de filtro"
          >
            <Filter size={18} />
          </button>
          <button 
            onClick={loadData}
            disabled={loading}
            className="p-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {loading && !stats ? (
        <div className="text-center py-20 text-foreground-muted animate-pulse">Analizando miles de registros...</div>
      ) : stats && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <DollarSign size={80} />
              </div>
              <p className="text-sm font-bold text-foreground-muted uppercase tracking-wider mb-2">Ingresos Brutos</p>
              <h3 className="text-3xl font-black text-foreground">
                L. {stats.ingresosBrutos.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </h3>
              <div className={`flex items-center gap-1 mt-4 text-sm font-bold ${stats.crecimiento >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {stats.crecimiento >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                <span>{Math.abs(stats.crecimiento).toFixed(1)}% vs periodo anterior</span>
              </div>
            </div>

            <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <Package size={80} />
              </div>
              <p className="text-sm font-bold text-foreground-muted uppercase tracking-wider mb-2">Costo de Productos Vendidos</p>
              <h3 className="text-3xl font-black text-rose-400">
                L. {stats.costoTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </h3>
              <div className="flex items-center gap-1 mt-4 text-sm text-foreground-muted font-medium">
                <span>Inversión en los productos que se vendieron</span>
              </div>
            </div>

            <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group border-t-2 border-emerald-500">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <TrendingUp size={80} className="text-emerald-500" />
              </div>
              <p className="text-sm font-bold text-emerald-400 uppercase tracking-wider mb-2">Ganancia Neta (Utilidad)</p>
              <h3 className="text-3xl font-black text-emerald-400">
                L. {stats.gananciaNeta.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </h3>
              <div className="flex items-center gap-1 mt-4 text-sm text-foreground-muted font-medium">
                <span>Libre de costos de producto</span>
              </div>
            </div>

            <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <FileText size={80} />
              </div>
              <p className="text-sm font-bold text-foreground-muted uppercase tracking-wider mb-2">Margen de Ganancia</p>
              <h3 className="text-3xl font-black text-blue-400">
                {stats.margenNeta.toFixed(2)}%
              </h3>
              <div className="w-full bg-slate-800 rounded-full h-1.5 mt-5 overflow-hidden">
                <div className="bg-blue-400 h-1.5 rounded-full" style={{ width: `${Math.min(stats.margenNeta, 100)}%` }}></div>
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Main Area Chart - Tendencia de Ganancias */}
            <div className="lg:col-span-2 glass-panel p-6 rounded-2xl">
              <h3 className="text-lg font-bold text-foreground mb-6">Tendencia de Ingresos vs Costos</h3>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.chartDataDias} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-border)" vertical={false} />
                    <XAxis 
                      dataKey="fecha" 
                      stroke="var(--foreground-muted)" 
                      fontSize={12} 
                      tickFormatter={(val) => {
                        const date = new Date(val);
                        date.setMinutes(date.getMinutes() + date.getTimezoneOffset());
                        return format(date, "d MMM", { locale: es });
                      }}
                    />
                    <YAxis 
                      stroke="var(--foreground-muted)" 
                      fontSize={12}
                      tickFormatter={(val) => `L${val/1000}k`}
                    />
                    <RechartsTooltip 
                      contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                      formatter={(value: any) => [`L. ${Number(value).toFixed(2)}`, '']}
                      labelFormatter={(label: any) => {
                        const date = new Date(label);
                        date.setMinutes(date.getMinutes() + date.getTimezoneOffset());
                        return format(date, "EEEE d 'de' MMMM", { locale: es });
                      }}
                    />
                    <Legend />
                    <Bar name="Ingresos Brutos" dataKey="ingresos" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar name="Costos" dataKey="costos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Pie Chart - Metodos de Pago */}
            <div className="glass-panel p-6 rounded-2xl flex flex-col">
              <h3 className="text-lg font-bold text-foreground mb-2">Desglose por Formas de Pago</h3>
              <div className="flex-1 h-[250px] w-full min-h-[250px]">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip 
                        formatter={(value: any) => [`L. ${Number(value).toFixed(2)}`, 'Monto']}
                        contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                      />
                      <Legend verticalAlign="bottom" height={36} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-foreground-muted">Sin datos de pago</div>
                )}
              </div>
            </div>

          </div>

          {/* Top Products Table */}
          <div className="glass-panel p-6 rounded-2xl">
            <h3 className="text-lg font-bold text-foreground mb-6 flex items-center gap-2">
              <Package size={20} className="text-emerald-400"/> Top 10 Productos Más Rentables
            </h3>
            
            <div className="overflow-x-auto pb-4">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--surface-border)] text-xs font-bold text-foreground-muted uppercase tracking-wider">
                    <th className="pb-3 pl-2">Producto</th>
                    <th className="pb-3 text-center">Unidades Vendidas</th>
                    <th className="pb-3 text-right">Ingresos Generados</th>
                    <th className="pb-3 text-right pr-2">Ganancia Libre</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--surface-border)]">
                  {stats.topProductos.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-foreground-muted">No hay ventas registradas en este periodo</td>
                    </tr>
                  ) : (
                    stats.topProductos.map((p: any, idx: number) => (
                      <tr key={idx} className="hover:bg-white/5 transition-colors">
                        <td className="py-4 pl-2 font-medium text-foreground flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold shrink-0">
                            {idx + 1}
                          </span>
                          <span className="line-clamp-1">{p.nombre}</span>
                        </td>
                        <td className="py-4 text-center text-foreground-muted">{p.cantidad}</td>
                        <td className="py-4 text-right text-foreground-muted">L. {p.ingresos.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="py-4 text-right font-bold text-emerald-400 pr-2">L. {p.ganancia.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Libro Diario (Vista Clásica) */}
          <div className="glass-panel p-6 rounded-2xl relative overflow-hidden bg-[#fffdf0] dark:bg-[#fffdf0]/10">
            {/* Lined notebook effect background */}
            <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ backgroundImage: 'repeating-linear-gradient(transparent, transparent 31px, #3b82f6 32px)', backgroundSize: '100% 32px', marginTop: '64px' }}></div>
            <div className="absolute left-10 top-0 bottom-0 w-px bg-red-400/50 pointer-events-none"></div>
            
            <div className="relative z-10 pl-8">
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-6 flex items-center gap-2 font-serif border-b-2 border-slate-800/10 dark:border-slate-100/10 pb-2">
                <BookOpen size={24} className="text-blue-500"/> Libro Diario de Ventas (Vista Clásica)
              </h3>
              
              <div className="overflow-x-auto pb-4">
                <table className="w-full min-w-[600px] text-left border-collapse font-mono text-sm">
                  <thead>
                    <tr className="text-slate-600 dark:text-slate-300 font-bold border-b-2 border-slate-300/30">
                      <th className="py-2.5 w-20 text-center">Cant.</th>
                      <th className="py-2.5">Producto / Servicio</th>
                      <th className="py-2.5 w-40">Ref.</th>
                      <th className="py-2.5 text-right w-32">P. Venta</th>
                      <th className="py-2.5 text-right w-36 pr-4">Ganancia Neta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupedLibroDiario.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 italic">El cuaderno está en blanco (No hay ventas)</td>
                      </tr>
                    ) : (
                      groupedLibroDiario.map((group) => {
                        const isExpanded = Boolean(expandedSales[group.groupKey]);
                        const gananciaPositiva = group.totalGanancia >= 0;

                        return (
                          <React.Fragment key={group.groupKey}>
                            {/* FILA PADRE (VENTA / RECIBO AGRUPADO) */}
                            <tr
                              onClick={() => group.hasBreakdown && toggleSaleExpand(group.groupKey)}
                              className={`border-b border-blue-500/10 transition-colors ${
                                group.hasBreakdown ? 'cursor-pointer select-none' : ''
                              } ${
                                group.isAnulada
                                  ? 'opacity-60 line-through hover:opacity-80 bg-red-500/5'
                                  : isExpanded
                                    ? 'bg-blue-500/10 dark:bg-blue-500/15'
                                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                              }`}
                            >
                              <td className="py-2.5 text-center font-bold text-slate-700 dark:text-slate-300">
                                <div className="flex items-center justify-center gap-1">
                                  {group.hasBreakdown ? (
                                    <span
                                      className={`inline-flex items-center justify-center w-5 h-5 rounded-md transition-colors ${
                                        isExpanded
                                          ? 'bg-blue-600 text-white shadow-sm'
                                          : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                      }`}
                                      title={isExpanded ? 'Ocultar desglose' : 'Ver desglose de venta'}
                                    >
                                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </span>
                                  ) : (
                                    <span className="w-5 inline-block" />
                                  )}
                                  <span>{group.hasBreakdown ? group.cantidadPrincipal : group.totalCantidad}</span>
                                </div>
                              </td>
                              <td className="py-2.5 pr-3 text-slate-800 dark:text-slate-200 leading-snug">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold break-words">{group.tituloPrincipal}</span>
                                  {group.hasBreakdown && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-500/20 shrink-0">
                                      <Layers size={11} />
                                      {group.items.length} ítems
                                      {group.insumosCount > 0 && (
                                        <span className="text-amber-700 dark:text-amber-300 ml-0.5">
                                          ({group.insumosCount === 1 ? '+1 insumo' : `+${group.insumosCount} insumos`})
                                        </span>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 whitespace-nowrap">
                                {group.id_venta > 0 ? (
                                  <Link
                                    href={`/historial/recibos?id_venta=${group.id_venta}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-blue-600 hover:underline dark:text-blue-400 font-medium"
                                  >
                                    #{group.id_venta} ({group.hora})
                                  </Link>
                                ) : (
                                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                                    Abono ({group.hora})
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 text-right font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                L. {group.totalIngreso.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </td>
                              <td
                                className={`py-2.5 text-right font-bold pr-4 whitespace-nowrap ${
                                  gananciaPositiva
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {gananciaPositiva ? '' : '-'}L. {Math.abs(group.totalGanancia).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </td>
                            </tr>

                            {/* SUB-FILAS DESPLEGABLES (DESGLOSE DE ÍTEMS E INSUMOS) */}
                            {group.hasBreakdown && isExpanded && group.items.map((sub: any, subIdx: number) => {
                              const subIngreso = Number(sub.ingreso || 0);
                              const subGanancia = Number(sub.ganancia || 0);
                              const subCosto = Math.max(0, subIngreso - subGanancia);
                              const subGananciaPos = subGanancia >= 0;
                              const isInsumo = String(sub.producto || '').toUpperCase().includes('[INSUMO');

                              return (
                                <tr
                                  key={`${group.groupKey}-sub-${subIdx}`}
                                  className="bg-slate-900/[0.04] dark:bg-black/35 border-b border-blue-500/10 border-l-4 border-l-blue-500/50 text-xs transition-colors"
                                >
                                  <td className="py-2.5 text-center font-semibold text-slate-500 dark:text-slate-400 pl-4">
                                    ↳ {sub.cantidad}x
                                  </td>
                                  <td className="py-2.5 pl-3 pr-3 leading-snug text-slate-700 dark:text-slate-300">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                      <span className={`break-words ${isInsumo ? 'text-amber-700 dark:text-amber-300 font-semibold' : 'font-medium'}`}>
                                        {sub.producto}
                                      </span>
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                                        Costo: L. {subCosto.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 text-slate-400 dark:text-slate-500 text-[11px]">
                                    Ítem {subIdx + 1} de {group.items.length}
                                  </td>
                                  <td className="py-2.5 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                    L. {subIngreso.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                  </td>
                                  <td
                                    className={`py-2.5 text-right font-bold pr-4 whitespace-nowrap ${
                                      subGananciaPos
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                  >
                                    {subGananciaPos ? '' : '-'}L. {Math.abs(subGanancia).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        );
                      })
                    )}
                    {/* Fila de Totales estilo cuaderno */}
                    {stats.libroDiario && stats.libroDiario.length > 0 && (
                      <tr>
                        <td colSpan={3}></td>
                        <td className="py-4 text-right font-serif italic text-slate-500 pr-4">Total:</td>
                        <td className="py-4 text-right font-bold text-lg text-emerald-600 dark:text-emerald-400 border-t-2 border-slate-800/30 dark:border-slate-100/30 pr-4">
                          L. {stats.libroDiario.reduce((acc: number, item: any) => acc + item.ganancia, 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Icono faltante
function BarChart3(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </svg>
  );
}
