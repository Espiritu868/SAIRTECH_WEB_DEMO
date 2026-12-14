"use client";

import React, { useState, useEffect } from "react";
import { Search, Plus, Minus, Trash2, Package, Send, FileCheck, XCircle, Clock, AlertTriangle, CheckCircle2, MapPin } from "lucide-react";
import { getTiendasDestino, procesarTraslado, getSolicitudesEntrantes, cancelarSolicitud, completarTrasladoSolicitud, actualizarCantidadDetalleSolicitud, eliminarDetalleSolicitud } from "./traslados/actions";
import { useStore } from "@/context/StoreContext";
import TrasladoOTPModal from "./TrasladoOTPModal";
import { getPrintSettings, printHTMLSilent } from "@/lib/PrintService";

export default function TrasladosTab({ inventario, pantallasList = [] }: { inventario: any[], pantallasList?: any[] }) {
  const { activeStoreId, boundStoreName } = useStore();
  const [activeTab, setActiveTab] = useState<'manual' | 'solicitudes'>('manual');
  const [tiendasDestino, setTiendasDestino] = useState<any[]>([]);
  const [selectedTienda, setSelectedTienda] = useState("");
  const [nota, setNota] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [cart, setCart] = useState<any[]>([]);
  
  const [searchTerm, setSearchTerm] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  
  // OTP State
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingSolicitudId, setPendingSolicitudId] = useState<number | null>(null);

  // Solicitudes State
  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [selectedGroupName, setSelectedGroupName] = useState<string | null>(null);
  const [scannedItems, setScannedItems] = useState<{[key: string]: number}>({});
  const [scanTerm, setScanTerm] = useState("");
  const [busyDetalleKey, setBusyDetalleKey] = useState<string | null>(null);

  const unifiedInventory = [
    ...inventario.filter(p => !p.es_servicio).flatMap(p => {
      if (p.es_variable && p.variantes && p.variantes.length > 0) {
        const variantItems = p.variantes.map((v: any) => ({
          ...p,
          cartId: `e-${p.id_producto}-v-${v.id_variante}`,
          id_producto: p.id_producto,
          id_variante: v.id_variante,
          nombre: `${p.nombre} - ${v.nombre_variante}`,
          codigo_barras: v.codigo_barras || `VAR${v.id_variante}`,
          stock: v.stock || 0,
          tipo: 'estandar' as const
        }));
        if ((p.stock_padre || 0) > 0) {
          variantItems.push({
            ...p,
            cartId: `e-${p.id_producto}-base`,
            id_producto: p.id_producto,
            id_variante: undefined,
            nombre: `${p.nombre} (Stock Base)`,
            codigo_barras: p.codigo_barras || `PRD${p.id_producto}`,
            stock: p.stock_padre || 0,
            tipo: 'estandar' as const
          });
        }
        return variantItems;
      }
      return [{
        ...p,
        cartId: `e-${p.id_producto}`,
        id_producto: p.id_producto,
        id_variante: undefined,
        tipo: 'estandar' as const
      }];
    }),
    ...pantallasList.map(p => ({
      ...p,
      cartId: `k-${p.id_pantalla}`,
      id_producto: p.id_pantalla, // mapped for compatibility
      id_variante: undefined,
      id_pantalla: p.id_pantalla,
      nombre: `Pantalla ${p.modelo_equipo || p.modelo}${p.modelo_base_calidad ? ` ${p.modelo_base_calidad}` : ''}`,
      codigo_barras: p.codigo_barras,
      stock: p.stock,
      tipo: 'knijico' as const
    }))
  ];

  useEffect(() => {
    if (activeStoreId) {
      getTiendasDestino(Number(activeStoreId)).then(res => {
        if (res.success) setTiendasDestino(res.data || []);
      });
      loadSolicitudes();
    }
  }, [activeStoreId]);

  const loadSolicitudes = async () => {
    const res = await getSolicitudesEntrantes(Number(activeStoreId));
    if (res.success) setSolicitudes(res.data || []);
  };

  const addToCart = (producto: any) => {
    setErrorMsg("");
    setSuccessMsg("");
    if (producto.stock <= 0) {
      setErrorMsg("Este producto no tiene stock disponible.");
      return;
    }
    
    setCart(prev => {
      const existing = prev.find(p => p.cartId === producto.cartId);
      if (existing) {
        if (existing.cantidad >= producto.stock) {
          setErrorMsg("No puedes trasladar más del stock actual.");
          return prev;
        }
        return prev.map(p => p.cartId === producto.cartId ? { ...p, cantidad: p.cantidad + 1 } : p);
      }
      return [...prev, { ...producto, cantidad: 1 }];
    });
  };

  const updateQuantity = (cartId: string, delta: number) => {
    setErrorMsg("");
    setSuccessMsg("");
    setCart(prev => {
      return prev.map(p => {
        if (p.cartId === cartId) {
          const newQ = p.cantidad + delta;
          if (newQ > p.stock) {
            setErrorMsg("Supera el stock actual.");
            return p;
          }
          if (newQ <= 0) return p;
          return { ...p, cantidad: newQ };
        }
        return p;
      });
    });
  };

  const removeFromCart = (cartId: string) => {
    setCart(prev => prev.filter(p => p.cartId !== cartId));
  };

  const searchResults = unifiedInventory.filter(p => {
    if (p.es_servicio) return false;
    if (searchTerm.length === 0) return false;
    const term = searchTerm.trim().toLowerCase();
    const isKnijico13_0 = /^000\d{10}$/.test(term);
    const termWith7 = isKnijico13_0 ? '7' + term.substring(1) : undefined;
    const idNum = isKnijico13_0 ? parseInt(term, 10) : undefined;

    const matchesKnijico = p.tipo === 'knijico' && (
      (termWith7 && p.codigo_barras && p.codigo_barras.toLowerCase() === termWith7) ||
      (idNum !== undefined && p.id_pantalla === idNum)
    );

    return (
      matchesKnijico ||
      p.nombre.toLowerCase().includes(term) ||
      (p.codigo_barras && p.codigo_barras.toLowerCase().includes(term))
    );
  }).slice(0, 5);

  const handleProcessTransfer = () => {
    setErrorMsg("");
    setSuccessMsg("");
    if (!activeStoreId) {
      setErrorMsg("No se ha detectado la sucursal actual de origen. Por favor configure la sucursal de esta terminal.");
      return;
    }
    if (cart.length === 0) {
      setErrorMsg("El carrito está vacío.");
      return;
    }
    if (!selectedTienda) {
      setErrorMsg("Seleccione una tienda destino.");
      return;
    }
    setShowPinModal(true);
  };

  const executeTransfer = async (otpCode: string, hash: string, timestamp: number): Promise<{ success: boolean; error?: string }> => {
    setIsProcessing(true);
    
    try {
      let res;
      // Solo completar solicitudes si estamos explícitamente en la pestaña de solicitudes recibidas
      if (activeTab === 'solicitudes' && selectedGroup) {
        res = await completarTrasladoSolicitud(selectedGroup.solicitudesIds, 1, otpCode, hash, timestamp);
      } else {
        if (!activeStoreId) {
          setIsProcessing(false);
          const err = "No se ha detectado la sucursal de origen actual.";
          setErrorMsg(err);
          return { success: false, error: err };
        }
        if (!selectedTienda) {
          setIsProcessing(false);
          const err = "Seleccione una tienda destino.";
          setErrorMsg(err);
          return { success: false, error: err };
        }
        const payload = cart.map(item => ({ 
          id_producto: item.tipo === 'estandar' ? item.id_producto : undefined, 
          id_variante: item.tipo === 'estandar' ? item.id_variante : undefined,
          id_pantalla: item.tipo === 'knijico' ? item.id_pantalla : undefined,
          cantidad: item.cantidad,
          tipo: item.tipo,
          nombre: item.nombre
        }));
        res = await procesarTraslado(Number(activeStoreId), Number(selectedTienda), 1, nota, payload, otpCode, hash, timestamp);
      }

      setIsProcessing(false);
      
      if (res.success) {
        setSuccessMsg("Traslado procesado correctamente. Imprimiendo comprobante...");
        
        const tiendaOrigenNombre = (res as any).tiendaOrigenNombre || boundStoreName || "Sucursal de Origen";
        const tiendaDestinoNombre = (activeTab === 'solicitudes' && selectedGroup) 
          ? selectedGroup.tiendaSolicitante || "Destino"
          : tiendasDestino.find(t => t.IdTienda.toString() === selectedTienda)?.Nombre || "Destino";
        const usuarioEmisorNombre = (res as any).usuarioNombre || "Usuario en sesión";
        
        const receiptCart = (activeTab === 'solicitudes' && selectedGroup) ? selectedGroup.detallesTotales : cart;
        
        const html = `
          <div style="font-family: monospace; font-size: 12px; width: 100%;">
            <h2 style="text-align: center; margin: 0; font-size: 16px;">COMPROBANTE DE TRASLADO</h2>
            <p style="text-align: center; margin: 5px 0;">ID: #${(res as any).trasladoId || (selectedGroup ? selectedGroup.solicitudesIds.join(',') : 'N/A')}</p>
            <hr style="border-top: 1px dashed black;"/>
            <p><strong>De:</strong> ${tiendaOrigenNombre}</p>
            <p><strong>A:</strong> ${tiendaDestinoNombre}</p>
            <p><strong>Fecha:</strong> ${new Date().toLocaleString()}</p>
            ${nota ? `<p><strong>Nota:</strong> ${nota}</p>` : ''}
            <hr style="border-top: 1px dashed black;"/>
            <table style="width: 100%; border-collapse: collapse; text-align: left;">
              <thead><tr><th>Cant</th><th>Producto</th></tr></thead>
              <tbody>
                ${receiptCart.map((item: any) => `<tr><td style="vertical-align: top;">${item.cantidad}</td><td>${item.nombre}</td></tr>`).join('')}
              </tbody>
            </table>
            <hr style="border-top: 1px dashed black;"/>
            <p style="text-align: center; font-size: 10px;">Enviado por: ${usuarioEmisorNombre}</p>
          </div>
        `;

        try {
          const settings = getPrintSettings();
          if (settings.receiptPrinter) {
             await printHTMLSilent(settings.receiptPrinter, html);
          }
        } catch (printErr) {
          console.warn("No se pudo imprimir comprobante térmico:", printErr);
        }

        setCart([]);
        setNota("");
        setSelectedTienda("");
        setSelectedGroupName(null);
        setScannedItems({});
        if (activeTab === 'solicitudes') loadSolicitudes();
        return { success: true };
      } else {
        setErrorMsg(res.error || "Ocurrió un error.");
        return { success: false, error: res.error || "Ocurrió un error al procesar el traslado." };
      }
    } catch (err: any) {
      setIsProcessing(false);
      const msg = err.message || "Error inesperado al procesar traslado.";
      setErrorMsg(msg);
      return { success: false, error: msg };
    }
  };

  const handleCancelSolicitud = async (ids: number[]) => {
    if (!confirm("¿Está seguro de rechazar/cancelar estas solicitudes?")) return;
    let allSuccess = true;
    for (const id of ids) {
       const res = await cancelarSolicitud(id);
       if (!res.success) allSuccess = false;
    }
    
    if (allSuccess) {
      setSuccessMsg("Solicitudes rechazadas correctamente.");
      setSelectedGroupName(null);
      loadSolicitudes();
    } else {
      setErrorMsg("Ocurrió un error al cancelar algunas solicitudes.");
      loadSolicitudes();
    }
  };

  const handleScanFulfillment = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && scanTerm.trim()) {
      setErrorMsg("");
      const term = scanTerm.trim().toLowerCase();
      const isKnijico13_0 = /^000\d{10}$/.test(term);
      const isKnijico13_7 = /^7\d{12}$/.test(term);
      const termWith7 = isKnijico13_0 ? '7' + term.substring(1) : (isKnijico13_7 ? term : undefined);
      const idNum = (isKnijico13_0 || isKnijico13_7) ? parseInt(term, 10) : undefined;
      const detalles = selectedGroup?.detallesTotales || [];

      // Pasada 1: Coincidencia exacta por código de barras o formato interno (PRD, VAR, KNJ, Knijico 13 dígitos)
      let itemToFulfill = detalles.find((d: any) => {
        if (d.codigo_barras && d.codigo_barras.toLowerCase() === term) return true;
        if (d.isKnijico) {
          const knijicoId = d.id_pantalla || d.id_producto;
          if (knijicoId !== undefined && term === `knj-${knijicoId}`) return true;
          if (termWith7 && d.codigo_barras && d.codigo_barras.toLowerCase() === termWith7) return true;
          if (idNum !== undefined && knijicoId === idNum) return true;
          return false;
        }
        if (d.id_variante) {
          return term === `var${d.id_variante}` || term === `var-${d.id_variante}`;
        }
        if (d.id_producto) {
          return term === `prd${d.id_producto}` || term === `prd-${d.id_producto}`;
        }
        return false;
      });

      // Pasada 2: Solo si ningún código coincidió exactamente, buscar por coincidencia de nombre
      if (!itemToFulfill) {
        itemToFulfill = detalles.find((d: any) => d.nombre && d.nombre.toLowerCase().includes(term));
      }

      if (!itemToFulfill) {
        setErrorMsg("El producto escaneado NO es parte de este grupo de solicitudes.");
      } else {
        const currentScanned = scannedItems[itemToFulfill.cartId] || 0;
        if (currentScanned >= itemToFulfill.cantidad) {
          setErrorMsg("Ya has escaneado todas las unidades requeridas de este producto.");
        } else {
          setScannedItems(prev => ({ ...prev, [itemToFulfill.cartId]: currentScanned + 1 }));
          setSuccessMsg(`✅ ${itemToFulfill.nombre} escaneado correctamente.`);
        }
      }
      setScanTerm("");
    }
  };

  const isSolicitudFullyScanned = () => {
    if (!selectedGroup) return false;
    return selectedGroup.detallesTotales.every((d: any) => (scannedItems[d.cartId] || 0) === d.cantidad);
  };

  // Group solicitudes by branch
  const groupedSolicitudes = React.useMemo(() => {
    const map = solicitudes.reduce((acc, sol) => {
      const tienda = sol.tiendaSolicitante;
      if (!acc[tienda]) {
        acc[tienda] = {
          tiendaSolicitante: tienda,
          solicitudesIds: [],
          detallesTotales: [],
          totalItems: 0
        };
      }
      acc[tienda].solicitudesIds.push(sol.IdTraslado);
      
      sol.detalles.forEach((d: any) => {
        // En actions.ts el cartId puede no estar, lo creamos si falta
        const isKnijico = d.isKnijico || !!d.id_pantalla;
        const cartId = isKnijico ? `k-${d.id_pantalla || d.id_producto}` : (d.id_variante ? `e-${d.id_producto}-v-${d.id_variante}` : `e-${d.id_producto}`);
        const detalleEntry = {
          IdDetalle: d.IdDetalle,
          IdTraslado: sol.IdTraslado,
          cantidad: d.cantidad
        };
        
        const existing = acc[tienda].detallesTotales.find((x: any) => x.cartId === cartId);
        if (existing) {
          existing.cantidad += d.cantidad;
          existing.detallesIds.push(detalleEntry);
        } else {
          acc[tienda].detallesTotales.push({
            ...d,
            cartId,
            detallesIds: [detalleEntry]
          });
        }
        acc[tienda].totalItems += d.cantidad;
      });
      return acc;
    }, {});
    return Object.values(map) as any[];
  }, [solicitudes]);

  const selectedGroup = React.useMemo(() => {
    if (!selectedGroupName) return null;
    return groupedSolicitudes.find(g => g.tiendaSolicitante === selectedGroupName) || null;
  }, [groupedSolicitudes, selectedGroupName]);

  const handleAdjustDetalleQty = async (item: any, delta: number) => {
    if (!item?.detallesIds || item.detallesIds.length === 0) return;
    const nuevaTotal = item.cantidad + delta;
    if (nuevaTotal < 1) return;

    setErrorMsg("");
    setSuccessMsg("");
    setBusyDetalleKey(item.cartId);

    try {
      let res: { success: boolean; error?: string };
      if (delta > 0) {
        const targetSub = item.detallesIds[item.detallesIds.length - 1];
        res = await actualizarCantidadDetalleSolicitud(targetSub.IdDetalle, targetSub.cantidad + delta);
      } else {
        const reducibleSub = [...item.detallesIds].reverse().find((s: any) => s.cantidad > 1);
        if (reducibleSub) {
          res = await actualizarCantidadDetalleSolicitud(reducibleSub.IdDetalle, reducibleSub.cantidad - 1);
        } else {
          const removableSub = item.detallesIds[item.detallesIds.length - 1];
          res = await eliminarDetalleSolicitud(removableSub.IdDetalle);
        }
      }

      if (res.success) {
        setScannedItems(prev => {
          const current = prev[item.cartId] || 0;
          if (current <= nuevaTotal) return prev;
          return { ...prev, [item.cartId]: nuevaTotal };
        });
        await loadSolicitudes();
      } else {
        setErrorMsg(res.error || "No se pudo actualizar la cantidad solicitada.");
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Error inesperado al actualizar la cantidad.");
    } finally {
      setBusyDetalleKey(null);
    }
  };

  const handleDeleteDetalle = async (item: any) => {
    if (!item?.detallesIds || item.detallesIds.length === 0) return;
    const ok = window.confirm(
      `¿Quitar "${item.nombre}" de esta solicitud pendiente?\n\nSi era el único ítem de la orden, la solicitud se marcará como cancelada.`
    );
    if (!ok) return;

    setErrorMsg("");
    setSuccessMsg("");
    setBusyDetalleKey(item.cartId);

    try {
      let canceladaCount = 0;
      for (const sub of item.detallesIds) {
        const res = await eliminarDetalleSolicitud(sub.IdDetalle);
        if (!res.success) {
          setErrorMsg(res.error || "No se pudo eliminar el ítem de la solicitud.");
          await loadSolicitudes();
          return;
        }
        if (res.solicitudCancelada) {
          canceladaCount++;
        }
      }

      setScannedItems(prev => {
        const next = { ...prev };
        delete next[item.cartId];
        return next;
      });
      await loadSolicitudes();
      setSuccessMsg(
        canceladaCount > 0
          ? `Ítem "${item.nombre}" quitado. La solicitud vacía pasó a estado Cancelado.`
          : `Ítem "${item.nombre}" quitado de la solicitud.`
      );
    } catch (e: any) {
      setErrorMsg(e?.message || "Error inesperado al quitar el ítem.");
    } finally {
      setBusyDetalleKey(null);
    }
  };

  return (
    <div className="relative flex flex-col gap-6 animate-in fade-in duration-500">
      {/* Alert Banners (In-flow to be always visible) */}
      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-400 p-4 rounded-xl flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle size={20} className="text-red-500 flex-shrink-0" />
            <span className="font-semibold text-sm">{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg("")} className="hover:opacity-70 p-1"><XCircle size={18}/></button>
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 p-4 rounded-xl flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={20} className="text-emerald-500 flex-shrink-0" />
            <span className="font-semibold text-sm">{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg("")} className="hover:opacity-70 p-1"><XCircle size={18}/></button>
        </div>
      )}

      <div className="flex border-b border-[var(--surface-border)] gap-4 pb-2">
        <button 
          onClick={() => { setActiveTab('manual'); setSelectedGroupName(null); setErrorMsg(""); setSuccessMsg(""); }} 
          className={`px-4 py-2 font-bold rounded-lg transition-colors ${activeTab === 'manual' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-black/40 text-foreground-muted hover:text-foreground'}`}
        >
          <Package className="inline-block mr-2" size={18}/>
          Traslado Manual
        </button>
        <button 
          onClick={() => { setActiveTab('solicitudes'); setErrorMsg(""); setSuccessMsg(""); }} 
          className={`px-4 py-2 font-bold rounded-lg transition-colors relative ${activeTab === 'solicitudes' ? 'bg-orange-500 text-white' : 'bg-slate-100 dark:bg-black/40 text-foreground-muted hover:text-foreground'}`}
        >
          <Clock className="inline-block mr-2" size={18}/>
          Solicitudes Recibidas
          {solicitudes.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs px-2 py-0.5 rounded-full shadow-lg font-black animate-pulse">
              {solicitudes.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'manual' && (
        <div className="flex flex-col md:flex-row gap-6">
          {/* Sección Izquierda: Buscador */}
          <div className="w-full md:w-1/2 flex flex-col gap-4">
            <div className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl p-5 shadow-sm">
              <h2 className="text-lg font-bold text-foreground mb-4 flex items-center">
                <Search className="mr-2 text-primary" size={20}/> Buscar Productos
              </h2>
          
          <div className="relative mb-4">
            <input 
              type="text" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Escanea el código de barras o busca por nombre..."
              className="w-full bg-slate-100 dark:bg-black/50 border border-[var(--surface-border)] rounded-lg pl-4 pr-10 py-3 text-foreground focus:outline-none focus:border-primary transition-colors text-lg"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            {searchResults.map(p => (
              <div key={p.cartId} className="flex items-center justify-between p-3 border border-[var(--surface-border)] rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer" onClick={() => addToCart(p)}>
                <div>
                  <div className="flex items-center">
                    {p.tipo === 'knijico' && <span className="bg-purple-100 text-purple-700 text-[10px] px-1.5 py-0.5 rounded font-bold mr-2 uppercase">Knijico</span>}
                    {p.id_variante && <span className="bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 text-[10px] px-1.5 py-0.5 rounded font-bold mr-2 uppercase">Variante</span>}
                    <p className="font-bold text-foreground">{p.nombre}</p>
                  </div>
                  <p className="text-xs text-foreground-muted">{p.codigo_barras || 'Sin código'}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-emerald-500">Stock: {p.stock}</p>
                  <button className="mt-1 bg-primary/10 text-primary p-1 rounded-md hover:bg-primary/20"><Plus size={16}/></button>
                </div>
              </div>
            ))}
            {searchTerm.length > 0 && searchResults.length === 0 && (
              <p className="text-center text-foreground-muted py-4">No se encontraron productos con stock.</p>
            )}
          </div>
        </div>
      </div>

      {/* Sección Derecha: Carrito de Traslado */}
      <div className="w-full md:w-1/2 flex flex-col gap-4">
        <div className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl p-5 shadow-sm flex flex-col h-full">
          <h2 className="text-lg font-bold text-foreground mb-4 flex items-center">
            <Package className="mr-2 text-primary" size={20}/> Paquete de Traslado
          </h2>
          
          <div className="mb-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Destino</label>
              <select value={selectedTienda} onChange={(e) => setSelectedTienda(e.target.value)} className="w-full bg-slate-100 dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none">
                <option value="">Seleccione sucursal de destino...</option>
                {tiendasDestino.map(t => (
                  <option key={t.IdTienda} value={t.IdTienda}>{t.Nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase mb-1">Nota (Opcional)</label>
              <input type="text" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Llevado por Mensajero Carlos" className="w-full bg-slate-100 dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-[200px] border-t border-[var(--surface-border)] pt-4">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-foreground-muted opacity-60">
                <Package size={48} className="mb-2" />
                <p>Carrito vacío</p>
              </div>
            ) : (
              <div className="space-y-3">
                {cart.map(item => (
                  <div key={item.cartId} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-black/30 rounded-lg border border-[var(--surface-border)]">
                    <div className="flex-1">
                      <p className="font-bold text-sm text-foreground line-clamp-1">
                        {item.tipo === 'knijico' && <span className="text-[10px] bg-purple-100 text-purple-700 px-1 py-0.5 rounded font-bold mr-1">K</span>}
                        {item.id_variante && <span className="text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 px-1 py-0.5 rounded font-bold mr-1">VAR</span>}
                        {item.nombre}
                      </p>
                      <p className="text-xs text-foreground-muted">Stock actual: {item.stock}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 bg-white dark:bg-black/50 rounded-md border border-[var(--surface-border)] p-1">
                        <button onClick={() => updateQuantity(item.cartId, -1)} className="p-1 text-red-500 hover:bg-red-500/10 rounded"><Minus size={14}/></button>
                        <span className="w-6 text-center text-sm font-bold">{item.cantidad}</span>
                        <button onClick={() => updateQuantity(item.cartId, 1)} className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded"><Plus size={14}/></button>
                      </div>
                      <button onClick={() => removeFromCart(item.cartId)} className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg"><Trash2 size={16}/></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-[var(--surface-border)]">
            <button 
              onClick={handleProcessTransfer}
              disabled={cart.length === 0 || isProcessing}
              className="w-full py-4 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-lg flex items-center justify-center transition-colors disabled:opacity-50"
            >
              <Send className="mr-2" />
              {isProcessing ? "Procesando..." : "Confirmar Traslado"}
            </button>
          </div>
        </div>
      </div>
      </div>
      )}

      {activeTab === 'solicitudes' && (
        <div className="flex flex-col md:flex-row gap-6">
          {/* Panel Izquierdo: Lista de Solicitudes */}
          <div className="w-full md:w-1/3 flex flex-col gap-4">
            <div className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl p-5 shadow-sm h-full">
              <h2 className="text-lg font-bold text-foreground mb-4">Solicitudes Pendientes</h2>
              
              {groupedSolicitudes.length === 0 ? (
                <div className="text-center text-foreground-muted p-8">
                  <CheckCircle2 size={48} className="mx-auto mb-2 text-emerald-500 opacity-50" />
                  No hay solicitudes pendientes.
                </div>
              ) : (
                <div className="space-y-3">
                  {groupedSolicitudes.map(group => (
                    <div 
                      key={group.tiendaSolicitante} 
                      onClick={() => { setSelectedGroupName(group.tiendaSolicitante); setScannedItems({}); setErrorMsg(""); setSuccessMsg(""); }}
                      className={`p-4 rounded-xl border cursor-pointer transition-all ${selectedGroup?.tiendaSolicitante === group.tiendaSolicitante ? 'bg-orange-500/10 border-orange-500 shadow-sm' : 'bg-slate-50 dark:bg-black/30 border-[var(--surface-border)] hover:border-orange-500/50'}`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-sm text-foreground">{group.tiendaSolicitante}</span>
                        <span className="text-xs bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400 px-2 py-0.5 rounded-full font-bold">Pendiente</span>
                      </div>
                      <div className="text-xs text-foreground-muted mt-2">
                        {group.solicitudesIds.length} solicitudes agrupadas<br/>
                        Total Items: {group.totalItems} unidades
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Panel Derecho: Escaneo y Confirmación */}
          <div className="w-full md:w-2/3 flex flex-col gap-4">
            {selectedGroup ? (
              <div className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl p-5 shadow-sm flex flex-col h-full animate-in slide-in-from-right-4 duration-300">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h2 className="text-xl font-black text-foreground">Órdenes Consolidadas</h2>
                    <p className="text-sm text-foreground-muted">Destino: {selectedGroup.tiendaSolicitante}</p>
                  </div>
                  <button onClick={() => handleCancelSolicitud(selectedGroup.solicitudesIds)} className="px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 dark:bg-red-900/30 dark:hover:bg-red-800/40 dark:text-red-400 font-bold rounded-lg text-sm flex items-center transition-colors">
                    <XCircle size={16} className="mr-2"/> Rechazar
                  </button>
                </div>

                <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800 p-4 rounded-xl mb-6">
                  <label className="block text-xs font-bold text-blue-700 dark:text-blue-400 uppercase mb-2">Paso 1: Escanear productos físicos</label>
                  <input 
                    type="text" 
                    value={scanTerm}
                    onChange={(e) => setScanTerm(e.target.value)}
                    onKeyDown={handleScanFulfillment}
                    placeholder="Escanea el código de barras aquí..."
                    className="w-full bg-white dark:bg-black/60 border border-blue-300 dark:border-blue-700 rounded-lg pl-4 pr-4 py-3 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow text-lg font-mono shadow-inner"
                    autoFocus
                  />
                  <p className="text-xs text-blue-600 dark:text-blue-400 mt-2 flex items-center">
                    <AlertTriangle size={14} className="mr-1"/> Debes escanear cada unidad solicitada para habilitar el traslado.
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto mb-4 border border-[var(--surface-border)] rounded-xl bg-slate-50/50 dark:bg-black/20 p-2">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--surface-border)] text-foreground-muted uppercase text-xs">
                        <th className="p-3 font-bold">Producto / Ubicación</th>
                        <th className="p-3 font-bold text-center">Cantidad</th>
                        <th className="p-3 font-bold text-center">Progreso</th>
                        <th className="p-3 font-bold text-right">Estado / Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedGroup.detallesTotales.map((item: any) => {
                        const scanned = scannedItems[item.cartId] || 0;
                        const isComplete = scanned === item.cantidad;
                        const isRowBusy = busyDetalleKey === item.cartId || isProcessing;
                        const stockInsuficiente = Number(item.stock_origen ?? 0) < item.cantidad;
                        return (
                          <tr key={item.cartId} className={`border-b border-[var(--surface-border)] last:border-0 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors ${isRowBusy ? 'opacity-60' : ''}`}>
                            <td className="p-3 font-medium text-foreground">
                              <div className="flex items-center flex-wrap gap-1.5">
                                {item.isKnijico && <span className="text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 px-1.5 py-0.5 rounded font-bold">KNIJICO</span>}
                                {item.id_variante && <span className="text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 px-1.5 py-0.5 rounded font-bold">VAR</span>}
                                <span className="font-bold">{item.nombre}</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span className="text-xs text-foreground-muted font-mono">{item.codigo_barras || 'N/A'}</span>
                                {item.isKnijico ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                                    📦 Lote: {item.lote || 'Sin lote'} • Caja #{item.numero_caja ?? 1}
                                  </span>
                                ) : (
                                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                                    item.ubicacion && item.ubicacion !== 'Sin ubicación'
                                      ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20'
                                      : 'bg-slate-200/70 dark:bg-slate-800 text-foreground-muted border-[var(--surface-border)]'
                                  }`}>
                                    <MapPin size={11} /> {item.ubicacion || 'Sin ubicación'}
                                  </span>
                                )}
                                <span className={`text-[11px] font-semibold ${stockInsuficiente ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                  Stock local: {item.stock_origen ?? 0}
                                </span>
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustDetalleQty(item, -1)}
                                  disabled={item.cantidad <= 1 || isRowBusy}
                                  title="Reducir cantidad"
                                  className="p-1.5 rounded-md bg-white dark:bg-black/40 border border-[var(--surface-border)] text-red-500 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                >
                                  <Minus size={13} />
                                </button>
                                <span className="w-7 text-center font-black text-foreground">
                                  {isRowBusy ? '...' : item.cantidad}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustDetalleQty(item, 1)}
                                  disabled={isRowBusy || item.cantidad >= Number(item.stock_origen ?? 0)}
                                  title={item.cantidad >= Number(item.stock_origen ?? 0) ? "Alcanzó el stock disponible en esta sucursal" : "Aumentar cantidad"}
                                  className="p-1.5 rounded-md bg-white dark:bg-black/40 border border-[var(--surface-border)] text-emerald-500 hover:bg-emerald-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                >
                                  <Plus size={13} />
                                </button>
                              </div>
                            </td>
                            <td className="p-3 text-center">
                              <span className={`px-2 py-1 rounded font-bold ${isComplete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-slate-200 text-slate-700 dark:bg-black/40 dark:text-slate-300'}`}>
                                {scanned} / {item.cantidad}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                {isComplete ? <CheckCircle2 className="inline text-emerald-500" size={20}/> : <Clock className="inline text-orange-400" size={20}/>}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDetalle(item)}
                                  disabled={isRowBusy}
                                  title="Quitar ítem de la solicitud"
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="pt-4 border-t border-[var(--surface-border)]">
                  <button 
                    onClick={() => {
                      setShowPinModal(true);
                    }}
                    disabled={!isSolicitudFullyScanned() || isProcessing}
                    className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-lg flex items-center justify-center transition-colors shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:shadow-none"
                  >
                    <FileCheck className="mr-2" />
                    {isProcessing ? "Procesando..." : "Confirmar y Procesar Traslado"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 dark:bg-black/30 border border-[var(--surface-border)] rounded-xl p-5 h-full flex flex-col items-center justify-center text-foreground-muted">
                <Package size={64} className="opacity-20 mb-4"/>
                <p>Seleccione una solicitud para ver los detalles e iniciar el escaneo.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {showPinModal && (
        <TrasladoOTPModal
          onConfirm={(otpCode, hash, timestamp) => executeTransfer(otpCode, hash, timestamp)}
          onClose={() => setShowPinModal(false)}
        />
      )}
    </div>
  );
}
