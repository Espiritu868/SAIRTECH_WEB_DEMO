"use client";

import React, { useState, useEffect } from "react";
import { useStore } from "@/context/StoreContext";
import { 
  DollarSign, Wrench, AlertTriangle, TrendingUp, TrendingDown, 
  ShoppingCart, PackageSearch, Activity, Award, 
  ShieldCheck, LockOpen, ArrowUpRight, Wallet, CreditCard, Banknote
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { 
  getDashboardStats, 
  getSalesChartData, 
  getTallerUrgente, 
  getCajaStatus, 
  getLowStockProducts 
} from "./dashboardActions";
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';

/** Formateador contable uniforme en Lempiras (L. 0.00 con separador de miles) */
function formatCurrency(amount: number | null | undefined): string {
  const num = Number(amount || 0);
  return `L. ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function Home() {
  const { activeStoreId } = useStore();

  const [stats, setStats] = useState<any>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [tallerUrgente, setTallerUrgente] = useState<any[]>([]);
  const [cajaStatus, setCajaStatus] = useState<any>(null);
  const [lowStockProducts, setLowStockProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros de fecha para la gráfica
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [chartLoading, setChartLoading] = useState(false);

  useEffect(() => {
    async function loadDashboard() {
      if (!activeStoreId) return;
      setLoading(true);

      const [statsRes, chartRes, tallerRes, cajaRes, stockRes] = await Promise.all([
        getDashboardStats(activeStoreId),
        getSalesChartData(activeStoreId),
        getTallerUrgente(activeStoreId),
        getCajaStatus(activeStoreId),
        getLowStockProducts(activeStoreId)
      ]);

      if (statsRes.success) setStats(statsRes.data);
      if (chartRes.success) setChartData(chartRes.data);
      if (tallerRes.success) setTallerUrgente(tallerRes.data);
      if (cajaRes.success) setCajaStatus(cajaRes);
      if (stockRes.success) setLowStockProducts(stockRes.data);

      setLoading(false);
    }
    loadDashboard();
  }, [activeStoreId]);

  // Actualización de la gráfica cuando cambian los filtros de fecha
  useEffect(() => {
    async function updateChart() {
      if (!activeStoreId) return;
      setChartLoading(true);
      const chartRes = await getSalesChartData(activeStoreId, startDate, endDate);
      if (chartRes.success) setChartData(chartRes.data);
      setChartLoading(false);
    }
    if ((startDate && endDate) || (!startDate && !endDate)) {
      updateChart();
    }
  }, [startDate, endDate, activeStoreId]);

  if (!activeStoreId) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] animate-in fade-in zoom-in duration-500">
        <div className="relative w-64 h-24 mb-6">
          <Image src="/sairtech.png" alt="SairTech Logo" fill className="object-contain drop-shadow-lg brightness-200" priority />
        </div>
        <h2 className="text-3xl font-bold text-foreground mb-3">Sistema de Gestión</h2>
        <p className="text-foreground-muted max-w-md text-center">
          Por favor, selecciona una sucursal en el menú superior para cargar el Centro de Mando.
        </p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-background/95 backdrop-blur-md border border-[var(--surface-border)] p-3 rounded-xl shadow-2xl">
          <p className="text-foreground-muted text-xs font-semibold mb-1">{label}</p>
          <p className="text-emerald-400 font-bold text-lg">{formatCurrency(payload[0].value)}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500 pb-20">
      
      {/* Header & Quick Actions */}
      <div className="flex flex-col xl:flex-row justify-between gap-6 items-start xl:items-center bg-surface/20 border border-[var(--surface-border)] p-6 rounded-2xl shadow-xl shadow-black/20">
        <div className="relative flex items-center gap-4">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16"></div>
          
          <div className="relative w-24 h-12 hidden sm:block">
            <Image src="/sairtech.png" alt="SairTech Logo" fill className="object-contain drop-shadow-md brightness-200" priority />
          </div>

          <div>
            <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent relative z-10">
              Centro de Mando
            </h1>
            <p className="text-[var(--foreground-muted)] text-sm mt-1 relative z-10">
              Vista general de operaciones - Tienda #{activeStoreId}
            </p>
          </div>
        </div>

        {/* Quick Actions Bar */}
        <div className="flex flex-wrap gap-3">
          <Link href="/pos" className="group flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white px-5 py-3 rounded-xl shadow-lg shadow-emerald-500/20 transition-all hover:scale-105 active:scale-95">
            <ShoppingCart size={20} />
            <span className="font-bold">Nueva Venta</span>
          </Link>
          <Link href="/taller/ingreso" className="group flex items-center gap-2 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white px-5 py-3 rounded-xl shadow-lg shadow-blue-500/20 transition-all hover:scale-105 active:scale-95">
            <Wrench size={20} />
            <span className="font-bold">Taller</span>
          </Link>
          <Link href="/inventario" className="group flex items-center gap-2 bg-surface hover:bg-[var(--surface-border)] border border-[var(--surface-border)] text-foreground px-5 py-3 rounded-xl transition-all hover:scale-105 active:scale-95">
            <PackageSearch size={20} className="text-orange-400" />
            <span className="font-medium">Inventario</span>
          </Link>
          <Link href="/caja" className="group flex items-center gap-2 bg-surface hover:bg-[var(--surface-border)] border border-[var(--surface-border)] text-foreground px-5 py-3 rounded-xl transition-all hover:scale-105 active:scale-95">
            <DollarSign size={20} className="text-emerald-400" />
            <span className="font-medium">Caja</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20">
          <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-foreground-muted">Sincronizando satélites y cargando métricas en tiempo real...</p>
        </div>
      ) : (
        <>
          {/* Main Stat Cards: 6 Tarjetas Financieras Corporativas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            
            {/* 1. Flujo de Caja Real (Hoy) */}
            <div className="glass-panel p-4 rounded-2xl relative overflow-hidden group hover:border-emerald-500/50 transition-all flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/10 rounded-full blur-xl -mr-8 -mt-8 group-hover:bg-emerald-500/20 transition-all"></div>
              <div>
                <p className="text-[var(--foreground-muted)] text-[11px] uppercase font-bold mb-1 flex items-center gap-1.5">
                  <Banknote size={14} className="text-emerald-400"/> Flujo de Caja Hoy
                </p>
                <h3 className="text-2xl font-black text-emerald-400 tracking-tight">
                  {formatCurrency(stats?.flujoCajaHoy)}
                </h3>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 flex flex-col gap-0.5 text-[11px]">
                <div className="flex justify-between text-foreground-muted">
                  <span>Líquido POS:</span>
                  <span className="font-semibold text-foreground">{formatCurrency(stats?.ventasLiquidasHoy)}</span>
                </div>
                <div className="flex justify-between text-foreground-muted">
                  <span>Abonos Deuda:</span>
                  <span className="font-bold text-emerald-300">+{formatCurrency(stats?.abonosHoy)}</span>
                </div>
              </div>
            </div>

            {/* 2. Facturación Total del Día */}
            <div className="glass-panel p-4 rounded-2xl relative overflow-hidden group hover:border-indigo-500/50 transition-all flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-500/10 rounded-full blur-xl -mr-8 -mt-8 group-hover:bg-indigo-500/20 transition-all"></div>
              <div>
                <p className="text-[var(--foreground-muted)] text-[11px] uppercase font-bold mb-1 flex items-center gap-1.5">
                  <CreditCard size={14} className="text-indigo-400"/> Ventas Totales Hoy
                </p>
                <h3 className="text-2xl font-black text-indigo-400 tracking-tight">
                  {formatCurrency(stats?.ventasTotalesHoy)}
                </h3>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 flex flex-col gap-0.5 text-[11px]">
                <div className="flex justify-between text-foreground-muted">
                  <span>A Crédito:</span>
                  <span className="font-semibold text-orange-400">{formatCurrency(stats?.ventasCreditoHoy)}</span>
                </div>
                <div className="flex justify-between text-foreground-muted">
                  <span>Al Contado:</span>
                  <span className="font-semibold text-foreground">{formatCurrency(stats?.ventasLiquidasHoy)}</span>
                </div>
              </div>
            </div>

            {/* 3. Ganancia Neta Real (Utilidad Global con COALESCE) */}
            <div className="glass-panel p-4 rounded-2xl relative overflow-hidden group hover:border-cyan-500/50 transition-all flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-20 h-20 bg-cyan-500/10 rounded-full blur-xl -mr-8 -mt-8 group-hover:bg-cyan-500/20 transition-all"></div>
              <div>
                <p className="text-[var(--foreground-muted)] text-[11px] uppercase font-bold mb-1 flex items-center gap-1.5">
                  <Wallet size={14} className="text-cyan-400"/> Ganancia Mes
                </p>
                <h3 className="text-2xl font-black text-cyan-400 tracking-tight">
                  {formatCurrency(stats?.gananciasMes)}
                </h3>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 flex flex-col gap-0.5 text-[11px]">
                <div className="flex justify-between text-foreground-muted">
                  <span>Ganancia Hoy:</span>
                  <span className="font-bold text-cyan-300">{formatCurrency(stats?.gananciasHoy)}</span>
                </div>
                <div className="flex justify-between text-foreground-muted">
                  <span>Margen Mes:</span>
                  <span className="font-semibold text-foreground">
                    {stats?.ventasMensuales?.esteMes > 0 
                      ? `${((stats.gananciasMes / stats.ventasMensuales.esteMes) * 100).toFixed(1)}%`
                      : '100%'}
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Comparativa Mensual & Crecimiento */}
            <div className="glass-panel p-4 rounded-2xl relative overflow-hidden group hover:border-blue-500/50 transition-all flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-20 h-20 bg-blue-500/10 rounded-full blur-xl -mr-8 -mt-8 group-hover:bg-blue-500/20 transition-all"></div>
              <div>
                <p className="text-[var(--foreground-muted)] text-[11px] uppercase font-bold mb-1 flex items-center gap-1.5">
                  <Activity size={14} className="text-blue-400"/> Ventas del Mes
                </p>
                <h3 className="text-2xl font-black text-foreground tracking-tight">
                  {formatCurrency(stats?.ventasMensuales?.esteMes)}
                </h3>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 flex flex-col gap-0.5 text-[11px]">
                <div className="flex justify-between items-center text-foreground-muted">
                  <span>vs Mes Ant:</span>
                  <div className={`flex items-center font-bold ${stats?.ventasMensuales?.crecimiento >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {stats?.ventasMensuales?.crecimiento >= 0 ? <TrendingUp size={13} className="mr-0.5"/> : <TrendingDown size={13} className="mr-0.5"/>}
                    {Math.abs(stats?.ventasMensuales?.crecimiento)?.toFixed(1)}%
                  </div>
                </div>
                <div className="flex justify-between text-foreground-muted truncate">
                  <span>Ant:</span>
                  <span className="font-medium text-foreground-muted">{formatCurrency(stats?.ventasMensuales?.mesAnterior)}</span>
                </div>
              </div>
            </div>

            {/* 5. Empleado del Mes */}
            <div className="glass-panel p-4 rounded-2xl relative overflow-hidden group hover:border-purple-500/50 transition-all flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-20 h-20 bg-purple-500/10 rounded-full blur-xl -mr-8 -mt-8 group-hover:bg-purple-500/20 transition-all"></div>
              <div>
                <p className="text-[var(--foreground-muted)] text-[11px] uppercase font-bold mb-1 flex items-center gap-1.5">
                  <Award size={14} className="text-purple-400"/> Top Vendedor
                </p>
                <h3 className="text-lg font-bold text-purple-400 truncate tracking-tight" title={stats?.topEmpleado?.nombre}>
                  @{stats?.topEmpleado?.nombre}
                </h3>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 flex flex-col gap-0.5 text-[11px]">
                <div className="flex justify-between text-foreground-muted">
                  <span>Facturado:</span>
                  <span className="font-bold text-foreground">{formatCurrency(stats?.topEmpleado?.total)}</span>
                </div>
                <div className="flex justify-between text-foreground-muted">
                  <span>Ganancia:</span>
                  <span className="font-bold text-emerald-400">{formatCurrency(stats?.topEmpleado?.ganancia)}</span>
                </div>
              </div>
            </div>

            {/* 6. Producto Top Ventas */}
            <div className="glass-panel p-4 rounded-2xl relative overflow-hidden group hover:border-orange-500/50 transition-all flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-20 h-20 bg-orange-500/10 rounded-full blur-xl -mr-8 -mt-8 group-hover:bg-orange-500/20 transition-all"></div>
              <div>
                <p className="text-[var(--foreground-muted)] text-[11px] uppercase font-bold mb-1 flex items-center gap-1.5">
                  <ShoppingCart size={14} className="text-orange-400"/> Top Producto
                </p>
                <h3 className="text-xs font-bold text-orange-400 line-clamp-2 leading-tight min-h-[32px]" title={stats?.topProducto?.nombre}>
                  {stats?.topProducto?.nombre}
                </h3>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 flex justify-between items-center text-[11px]">
                <span className="text-foreground-muted">Salidas Mes:</span>
                <span className="font-bold text-foreground bg-orange-500/10 px-2 py-0.5 rounded-md border border-orange-500/20">
                  {stats?.topProducto?.cantidad || 0} uds.
                </span>
              </div>
            </div>
            
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Gráfica de Ventas */}
            <div className="lg:col-span-2 glass-panel p-6 rounded-2xl border border-[var(--surface-border)] relative">
              {chartLoading && (
                <div className="absolute inset-0 bg-background/50 backdrop-blur-sm z-20 flex items-center justify-center rounded-2xl">
                  <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                </div>
              )}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <TrendingUp size={20} className="text-primary"/> Tendencia de Ventas (Lempiras)
                </h3>
                <div className="flex flex-col md:flex-row items-end md:items-center gap-3 relative z-30">
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        const now = new Date();
                        const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Tegucigalpa', year: 'numeric', month: '2-digit', day: '2-digit' });
                        const parts = formatter.formatToParts(now);
                        const getPart = (type: string) => parts.find(p => p.type === type)?.value;
                        const y = getPart('year');
                        const m = getPart('month');
                        const d = getPart('day');
                        const ds = `${y}-${m}-${d}`;
                        setStartDate(ds);
                        setEndDate(ds);
                      }}
                      className="text-xs bg-cyan-500/10 text-cyan-500 border border-cyan-500/20 px-3 py-1.5 rounded-lg hover:bg-cyan-500/20 transition-colors font-bold"
                    >Hoy</button>
                    <button 
                      onClick={() => {
                        setStartDate("");
                        setEndDate("");
                      }}
                      className="text-xs bg-cyan-500/10 text-cyan-500 border border-cyan-500/20 px-3 py-1.5 rounded-lg hover:bg-cyan-500/20 transition-colors font-bold"
                    >7 Días</button>
                  </div>
                  <div className="flex items-center gap-2 bg-background/50 p-1.5 rounded-xl border border-white/10">
                    <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="bg-transparent text-xs text-foreground outline-none px-2 cursor-pointer" />
                    <span className="text-foreground-muted text-xs font-bold">a</span>
                    <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="bg-transparent text-xs text-foreground outline-none px-2 cursor-pointer" />
                    {(startDate || endDate) && (
                      <button onClick={() => {setStartDate(""); setEndDate("");}} className="text-xs text-red-400 px-2 hover:underline font-bold">Limpiar</button>
                    )}
                  </div>
                </div>
              </div>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart 
                    data={chartData.length === 1 ? [{ name: '00:00', total: 0 }, chartData[0]] : chartData} 
                    margin={{ top: 15, right: 20, bottom: 5, left: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35}/>
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="name" stroke="rgba(255,255,255,0.3)" tick={{fill: 'rgba(255,255,255,0.5)', fontSize: 12}} />
                    <YAxis 
                      stroke="rgba(255,255,255,0.3)" 
                      tick={{fill: 'rgba(255,255,255,0.5)', fontSize: 12}} 
                      tickFormatter={(val) => `L. ${Number(val).toLocaleString('en-US')}`} 
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.1)', strokeWidth: 2, fill: 'transparent' }} />
                    <Area 
                      type="monotone" 
                      dataKey="total" 
                      stroke="#06b6d4" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#colorTotal)"
                      activeDot={{ r: 6, fill: "#06b6d4", stroke: "#fff", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Estado de Caja y Equipos en Taller */}
            <div className="space-y-6">
              
              {/* Estado de Caja */}
              <div className={`p-6 rounded-2xl border flex items-center justify-between ${cajaStatus?.isOpen ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider mb-1 text-foreground-muted">Estado de Caja</h3>
                  {cajaStatus?.isOpen ? (
                    <div className="flex items-center gap-2 text-emerald-400 font-bold text-xl">
                      <LockOpen size={24} /> CAJA ABIERTA
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-red-400 font-bold text-xl">
                      <ShieldCheck size={24} /> CAJA CERRADA
                    </div>
                  )}
                  {cajaStatus?.isOpen && (
                    <p className="text-xs text-foreground mt-2 opacity-70">
                      Por: @{cajaStatus.caja.UsuarioAbre.usuario}
                    </p>
                  )}
                </div>
                <Link href="/caja" className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-colors">
                  <ArrowUpRight size={20} className={cajaStatus?.isOpen ? 'text-emerald-400' : 'text-red-400'} />
                </Link>
              </div>

              {/* Taller Urgente */}
              <div className="glass-panel p-5 rounded-2xl border border-[var(--surface-border)] h-[250px] flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <AlertTriangle size={16} className="text-orange-400"/> Equipos en Taller
                  </h3>
                  <span className="bg-orange-500/20 text-orange-400 text-xs px-2.5 py-1 rounded-full font-bold">
                    {stats?.equiposTaller} pendientes
                  </span>
                </div>
                <div className="overflow-y-auto pr-2 flex-1 space-y-3 custom-scrollbar">
                  {tallerUrgente.length === 0 ? (
                    <p className="text-center text-foreground-muted text-sm my-auto">No hay equipos pendientes.</p>
                  ) : (
                    tallerUrgente.map(o => {
                      const days = Math.floor((new Date().getTime() - new Date(o.fecha_ingreso).getTime()) / (1000 * 3600 * 24));
                      return (
                        <Link href="/taller" key={o.id_orden} className="block bg-background/50 hover:bg-white/5 border border-white/5 p-3 rounded-lg transition-colors group">
                          <div className="flex justify-between items-start mb-1">
                            <span className="font-bold text-sm text-foreground truncate w-32">{o.Equipo?.modelo}</span>
                            <span className={`text-xs font-bold ${days > 3 ? 'text-red-400' : 'text-orange-400'}`}>{days} días</span>
                          </div>
                          <p className="text-xs text-foreground-muted truncate">{o.problema_reportado}</p>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>

            </div>
          </div>

          {/* Low Stock List (Top 10 más críticos desde SQL) */}
          <div className="glass-panel p-6 rounded-2xl border border-[var(--surface-border)]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <AlertTriangle size={20} className="text-red-400"/> Alertas de Stock Bajo
              </h3>
              <span className="bg-red-500/20 text-red-400 text-sm px-3 py-1 rounded-full font-bold">
                {stats?.productosBajos ?? lowStockProducts.length} productos críticos
              </span>
            </div>
            
            {lowStockProducts.length === 0 ? (
              <div className="text-center py-10 bg-background/30 rounded-xl border border-white/5">
                <ShieldCheck size={48} className="text-emerald-500/50 mx-auto mb-3" />
                <p className="text-foreground-muted font-medium">Todo en orden. No hay productos con bajo stock.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {lowStockProducts.map(p => (
                  <Link href={`/inventario?search=${encodeURIComponent(p.nombre)}`} key={p.id} className="flex items-center justify-between bg-background/50 hover:bg-white/5 p-3 rounded-xl border border-red-500/20 transition-colors group cursor-pointer" title="Haz click para editar este producto en el inventario">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="bg-red-500/10 p-2 rounded-lg text-red-400 shrink-0 group-hover:scale-110 transition-transform">
                        <PackageSearch size={16} />
                      </div>
                      <p className="text-sm font-medium text-foreground line-clamp-2 leading-tight">{p.nombre}</p>
                    </div>
                    <div className="text-right shrink-0 ml-4">
                      <p className="text-lg font-bold text-red-400">{p.stock}</p>
                      <p className="text-[10px] text-foreground-muted">Min: {p.minimo}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

        </>
      )}
    </div>
  );
}
