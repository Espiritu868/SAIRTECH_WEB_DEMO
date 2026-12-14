"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, ShoppingCart, User, Plus, Trash2, CheckCircle2, DollarSign, PackageSearch, Tag, ScanLine, Settings, Wrench, X, AlertTriangle, Printer, ArrowRight, Shield, Smartphone, Mail, Contact, Sparkles } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { searchPOSProduct, searchPOSClients, getPendingOrders, processSale, searchAllOrders, searchRegalias, updateOrderTrabajoRealizado, verificarDisponibilidadIMEIs, getDatosEmpresaTarjeta } from "./actions";
import { getCategoriasPoliticas } from "../admin/impresiones/actions";
import { getCajaActiva } from "@/app/caja/actions";
import TicketReceipt from "@/components/ui/TicketReceipt";
import PolizaReceipt from "@/components/ui/PolizaReceipt";
import TarjetaPresentacionReceipt from "@/components/ui/TarjetaPresentacionReceipt";
import CuentaClienteReceipt from "@/components/ui/CuentaClienteReceipt";
import CrearClienteModal from "@/components/clientes/CrearClienteModal";
import CrearCuentaModal from "@/components/pos/CrearCuentaModal";
import { PrintSettings, getPrintSettings, savePrintSettings, findPrinters, printHTMLSilent, printHTMLBrowserClean, generatePDF, PrintMode } from "@/lib/PrintService";

// Define los tipos para el carrito
type CartItem = {
  id_cart: string; // Único para manejar items repetidos o vinculados
  type: 'standard' | 'knijico' | 'service' | 'variant';
  id: number;
  codigo: string;
  nombre: string;
  cantidad: number;
  precio_venta: number;
  precio_tecnico: number;
  aplica_tecnico: boolean;
  usar_precio_tecnico: boolean;
  precio_final: number | string;
  subtotal: number;
  stock: number;
  costo: number;
  es_servicio?: boolean;
  aplica_regalia?: boolean;
  es_regalia?: boolean;
  regalia_de_id?: string;
  es_insumo?: boolean;
  trabajo_realizado?: string;
  solicitar_identificador?: boolean;
  dias_garantia?: number;
  imei?: string;
  politicas_garantia_categoria?: string;
  id_variante?: number | null;
};

type ToastMessage = {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning';
};

export default function POSClient() {
  const router = useRouter();
  const { activeStoreId } = useStore();
  
  // Toast State
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const showToast = (message: string, type: 'success' | 'error' | 'warning' = 'error') => {
    const id = Math.random().toString(36).substring(7);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };
  const [hasActiveCaja, setHasActiveCaja] = useState<boolean | null>(null);
  const [isCajaExpirada, setIsCajaExpirada] = useState<boolean>(false);

  // Verificar Caja Activa
  useEffect(() => {
    if (activeStoreId) {
      getCajaActiva(activeStoreId).then(res => {
        if (res.success && res.data) {
          setHasActiveCaja(true);
          if (res.data.isExpirada) setIsCajaExpirada(true);
        } else {
          setHasActiveCaja(false);
        }
      });
    }
  }, [activeStoreId]);

  // Estados Principales
  const [cart, setCart] = useState<CartItem[]>([]);
  const [client, setClient] = useState<{ id: number; type: 'cliente' | 'usuario'; nombre: string; identidad?: string }>({ id: 0, type: 'cliente', nombre: "Consumidor Final" });
  const [linkedOrder, setLinkedOrder] = useState<any | null>(null);
  
  const [globalWholesale, setGlobalWholesale] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("Efectivo");

  // Scanner y Búsqueda
  const [barcodeInput, setBarcodeInput] = useState("");
  const scannerRef = useRef<HTMLInputElement>(null);

  // Estados de carga y modales
  const [isProcessing, setIsProcessing] = useState(false);
  const [isManualSearchOpen, setIsManualSearchOpen] = useState(false);
  const [isClientSearchOpen, setIsClientSearchOpen] = useState(false);
  const [isOrderLinkOpen, setIsOrderLinkOpen] = useState(false);

  // Modales adicionales
  const [isFastServiceOpen, setIsFastServiceOpen] = useState(false);
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [fastServiceDesc, setFastServiceDesc] = useState("");
  const [fastServicePrice, setFastServicePrice] = useState("");

  const handleClientCreated = (nuevoCliente: any) => {
    const clientObj = {
      id: nuevoCliente.id_cliente,
      type: 'cliente' as const,
      nombre: `${nuevoCliente.nombre} ${nuevoCliente.apellido}`.trim(),
      identidad: nuevoCliente.numero_identidad || ''
    };
    setClient(clientObj);
    setIsCreatingClient(false);
    setIsClientSearchOpen(false);
    showToast(`Cliente ${clientObj.nombre} asignado`);
    setTimeout(() => scannerRef.current?.focus(), 100);
  };
  const [fastServiceCost, setFastServiceCost] = useState("");

  const [isCheckoutAuthOpen, setIsCheckoutAuthOpen] = useState(false);
  const [checkoutPassword, setCheckoutPassword] = useState("");

  const [isCatalogServiceOpen, setIsCatalogServiceOpen] = useState(false);
  const [catalogServiceProduct, setCatalogServiceProduct] = useState<any>(null);
  const [catalogServiceDesc, setCatalogServiceDesc] = useState("");
  const [catalogServiceCost, setCatalogServiceCost] = useState("");
  const [catalogServicePrice, setCatalogServicePrice] = useState("");
  
  const [isVariantModalOpen, setIsVariantModalOpen] = useState(false);
  const [variantProductSelection, setVariantProductSelection] = useState<any>(null);
  const [variantSelectionMode, setVariantSelectionMode] = useState<'sale' | 'insumo'>('sale');
  const [variantSearchTerm, setVariantSearchTerm] = useState("");
  
  // Receipt State
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptData, setReceiptData] = useState<any>(null);

  // Cuentas / Credenciales State
  const [isCrearCuentaModalOpen, setIsCrearCuentaModalOpen] = useState(false);
  const [isCuentaReceiptModalOpen, setIsCuentaReceiptModalOpen] = useState(false);
  const [cuentaReceiptData, setCuentaReceiptData] = useState<any>(null);

  // Tarjeta de Presentación State
  const [isTarjetaModalOpen, setIsTarjetaModalOpen] = useState(false);
  const [tarjetaData, setTarjetaData] = useState<any>(null);
  const [isLoadingTarjeta, setIsLoadingTarjeta] = useState(false);

  // Regalias State
  const [isRegaliaModalOpen, setIsRegaliaModalOpen] = useState(false);
  const [regaliaSearchTerm, setRegaliaSearchTerm] = useState("");
  const [regaliaSearchResults, setRegaliaSearchResults] = useState<any[]>([]);
  const [isSearchingRegalias, setIsSearchingRegalias] = useState(false);
  const [parentCartIdForRegalia, setParentCartIdForRegalia] = useState<string | null>(null);
  const [activeRegaliaTab, setActiveRegaliaTab] = useState<string>("TODAS");

  // Print Settings State
  const [printSettings, setPrintSettings] = useState<PrintSettings | null>(null);

  useEffect(() => {
    setPrintSettings(getPrintSettings());
  }, []);

  const handlePrint = async (targetId: 'print-root-factura' | 'print-root-poliza' | 'print-root-tarjeta' | 'print-root-cuenta') => {
    const activeSettings = printSettings || getPrintSettings();
    if (!activeSettings) return;
    
    if (activeSettings.mode === 'BROWSER') {
      await printHTMLBrowserClean(targetId);
    } else if (activeSettings.mode === 'PDF') {
      const dateStr = (receiptData?.fecha || cuentaReceiptData?.fecha || new Date().toLocaleString()).replace(/[/:\s]/g, '');
      await generatePDF(targetId, `Impresion_${targetId}_${dateStr}.pdf`);
    } else if (activeSettings.mode === 'QZTRAY') {
      if (!activeSettings.receiptPrinter) {
        showToast("No ha configurado una impresora térmica en los ajustes de QZ Tray");
        return;
      }
      await printHTMLSilent(activeSettings.receiptPrinter, targetId);
    }
  };

  const handleOpenTarjetaPresentacion = async () => {
    setIsLoadingTarjeta(true);
    try {
      const res = await getDatosEmpresaTarjeta(activeStoreId || undefined);
      if (res.success && res.data) {
        setTarjetaData(res.data);
        setIsTarjetaModalOpen(true);
      } else {
        showToast(res.error || "No se pudieron obtener los datos de la empresa", "error");
      }
    } catch (e: any) {
      console.error(e);
      showToast("Error al cargar datos de la empresa", "error");
    } finally {
      setIsLoadingTarjeta(false);
    }
  };

  const handleCuentaCreada = (data: any) => {
    setCuentaReceiptData(data);
    setIsCuentaReceiptModalOpen(true);
    showToast("Cuenta creada y guardada con éxito", "success");
    // Trigger auto print
    setTimeout(() => {
      handlePrint('print-root-cuenta');
    }, 350);
  };

  // Calculadora de Cambio (Efectivo) y Pagos Mixtos
  const [efectivoRecibido, setEfectivoRecibido] = useState("");
  const [pagosMixtos, setPagosMixtos] = useState({
    efectivo: "",
    tarjeta: "",
    transferencia: ""
  });

  // Refs de Debounce para Búsquedas
  const manualSearchTimeout = useRef<NodeJS.Timeout | null>(null);
  const clientSearchTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (manualSearchTimeout.current) clearTimeout(manualSearchTimeout.current);
      if (clientSearchTimeout.current) clearTimeout(clientSearchTimeout.current);
    };
  }, []);

  // Resultados de Búsqueda Manual
  const [activeSearchTab, setActiveSearchTab] = useState<'standard' | 'knijico'>('standard');
  const [manualSearchTerm, setManualSearchTerm] = useState("");
  const [manualSearchResults, setManualSearchResults] = useState<any[]>([]);
  const [isSearchingManual, setIsSearchingManual] = useState(false);
  const [posCategories, setPosCategories] = useState<any[]>([]);
  const [searchCategoryFilter, setSearchCategoryFilter] = useState<string>("ALL");

  useEffect(() => {
    getCategoriasPoliticas().then(setPosCategories);
  }, []);

  // Clientes y Órdenes
  const [clientSearchTerm, setClientSearchTerm] = useState("");
  const [clientSearchResults, setClientSearchResults] = useState<any[]>([]);
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const [isSearchingClients, setIsSearchingClients] = useState(false);
  
  // Órdenes Avanzadas
  const [orderSearchTerm, setOrderSearchTerm] = useState("");
  const [isSearchingOrders, setIsSearchingOrders] = useState(false);
  const [quickOrderInput, setQuickOrderInput] = useState("");

  // Asistente de Insumos (Órdenes de Taller)
  const [isOrderInsumoModalOpen, setIsOrderInsumoModalOpen] = useState(false);
  const [currentLinkingOrder, setCurrentLinkingOrder] = useState<any>(null);
  const [insumosList, setInsumosList] = useState<CartItem[]>([]);
  const [insumoSearchTerm, setInsumoSearchTerm] = useState("");
  const [isInsumoSearching, setIsInsumoSearching] = useState(false);
  const insumoScannerRef = useRef<HTMLInputElement>(null);

  // Modal de IMEI / Identificador al Facturar
  const [isIMEIModalOpen, setIsIMEIModalOpen] = useState(false);
  const [imeiInputs, setImeiInputs] = useState<Record<string, string>>({});
  const [imeiItems, setImeiItems] = useState<CartItem[]>([]);
  const [isCheckingImei, setIsCheckingImei] = useState(false);
  const [imeiError, setImeiError] = useState("");

  // Edición de Trabajo Realizado
  const [isTrabajoEditModalOpen, setIsTrabajoEditModalOpen] = useState(false);
  const [trabajoEditText, setTrabajoEditText] = useState("");
  const [selectedItemForEdit, setSelectedItemForEdit] = useState<CartItem | null>(null);
  const [isSavingTrabajo, setIsSavingTrabajo] = useState(false);

  // Auto-enfocar el scanner al cargar y al hacer click fuera
  useEffect(() => {
    if (scannerRef.current) scannerRef.current.focus();
    const handleWindowClick = (e: MouseEvent) => {
      // Si el click no fue en un input ni hay un modal abierto, enfoca el scanner
      if (
        !isManualSearchOpen && !isClientSearchOpen && !isOrderLinkOpen && !isFastServiceOpen && !isCatalogServiceOpen && !isVariantModalOpen &&
        !(e.target instanceof HTMLInputElement) && 
        !(e.target instanceof HTMLSelectElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        scannerRef.current?.focus();
      }
    };
    window.addEventListener('click', handleWindowClick);
    return () => window.removeEventListener('click', handleWindowClick);
  }, [isManualSearchOpen, isClientSearchOpen, isOrderLinkOpen]);

  // Recalcular precios si cambia el checkbox global
  useEffect(() => {
    setCart(prev => prev.map(item => {
      if (item.type !== 'service' && item.aplica_tecnico) {
        const usar = globalWholesale;
        const pFinal = usar ? item.precio_tecnico : item.precio_venta;
        return { ...item, usar_precio_tecnico: usar, precio_final: pFinal, subtotal: pFinal * item.cantidad };
      }
      return item;
    }));
  }, [globalWholesale]);

  // Recalcular el costo de la orden de taller en base a los insumos en el carrito
  useEffect(() => {
    if (linkedOrder) {
      const orderItem = cart.find(i => i.type === 'service' && i.nombre.includes('[TALLER]'));
      if (orderItem) {
        const totalInsumosCost = cart.filter(i => i.es_insumo).reduce((sum, item) => sum + (item.costo || 0) * item.cantidad, 0);
        const newOrderPrice = Math.max(0, linkedOrder.costo - totalInsumosCost);
        if (Number(orderItem.precio_final) !== newOrderPrice) {
          setCart(prev => prev.map(item => {
            if (item.id_cart === orderItem.id_cart) {
               return { ...item, precio_venta: newOrderPrice, precio_tecnico: newOrderPrice, precio_final: newOrderPrice, subtotal: newOrderPrice * item.cantidad };
            }
            return item;
          }));
        }
      }
    }
  }, [cart, linkedOrder]);

  // Funciones del Carrito
  const addToCart = (product: any, qty: number = 1, forceParent: boolean = false) => {
    if (product.es_servicio) {
       setCatalogServiceProduct(product);
       setCatalogServiceDesc("");
       setCatalogServiceCost(product.costo?.toString() || "0");
       setCatalogServicePrice(product.precio_venta?.toString() || "0");
       setIsCatalogServiceOpen(true);
       return;
    }

    if (product.es_variable && !forceParent) {
       setVariantSelectionMode('sale');
       setVariantProductSelection(product);
       setVariantSearchTerm("");
       setIsVariantModalOpen(true);
       return;
    }

    const itemVariantId = product.type === 'variant' && product.id_variante ? Number(product.id_variante) : null;
    const rawPrecioVenta = Number(product.precio_venta || 0);
    const rawPrecioTecnico = Number(product.precio_tecnico || 0);
    const rawCosto = Number(product.costo || 0);
    const safePrecioVenta = Number.isFinite(rawPrecioVenta) ? rawPrecioVenta : 0;
    const safePrecioTecnico = Number.isFinite(rawPrecioTecnico) ? rawPrecioTecnico : 0;
    const safeCosto = Number.isFinite(rawCosto) ? rawCosto : 0;

    setCart(prev => {
      // Buscar si ya existe (sin mezclar con insumos/regalías y diferenciando variante)
      const existing = prev.find(i => 
        !i.es_insumo &&
        !i.es_regalia &&
        i.type === product.type && 
        i.id === product.id && 
        (product.type === 'variant' ? (i.id_variante ?? null) === itemVariantId : true)
      );
      if (existing) {
        if (existing.cantidad + qty > existing.stock) {
          showToast("Stock insuficiente");
          return prev;
        }
        return prev.map(i => {
          if (i.id_cart === existing.id_cart) {
            const nuevaCant = i.cantidad + qty;
            const pFinalNum = Number(i.precio_final) || 0;
            return { ...i, cantidad: nuevaCant, subtotal: nuevaCant * pFinalNum };
          }
          return i;
        });
      }

      // Agregar nuevo
      const usarTecnico = Boolean(product.aplica_tecnico && globalWholesale);
      const pFinal = usarTecnico ? safePrecioTecnico : safePrecioVenta;
      
      const newItem: CartItem = {
        id_cart: Math.random().toString(36).substring(7),
        type: product.type,
        id: Number(product.id),
        id_variante: itemVariantId, // Capturar id_variante si viene
        codigo: product.codigo || '',
        nombre: product.nombre,
        cantidad: qty,
        precio_venta: safePrecioVenta,
        precio_tecnico: safePrecioTecnico,
        aplica_tecnico: Boolean(product.aplica_tecnico),
        usar_precio_tecnico: usarTecnico,
        precio_final: pFinal,
        subtotal: pFinal * qty,
        stock: Number(product.stock || 0),
        costo: safeCosto,
        aplica_regalia: Boolean(product.aplica_regalia),
        solicitar_identificador: Boolean(product.solicitar_identificador),
        dias_garantia: Number(product.dias_garantia || 0),
        politicas_garantia_categoria: product.politicas_garantia_categoria || ''
      };
      return [...prev, newItem];
    });

    // Validar si el producto agregado tiene garantía y no hay un cliente asignado
    if ((product.dias_garantia || 0) > 0 && client.nombre === "Consumidor Final") {
      setTimeout(() => {
        setIsClientSearchOpen(true);
        performClientSearch("");
      }, 150);
    }
  };

  const addVariantToCart = (product: any, variant: any) => {
    const qty = 1;
    const varId = Number(variant.id_variante);
    const rawVarPrecioVenta = variant.precio_venta != null && Number(variant.precio_venta) > 0
      ? Number(variant.precio_venta)
      : Number(product.precio_venta || 0);
    const rawVarPrecioTecnico = variant.precio_tecnico != null && Number(variant.precio_tecnico) > 0
      ? Number(variant.precio_tecnico)
      : Number(product.precio_tecnico || 0);
    const rawVarCosto = variant.costo != null && Number(variant.costo) > 0
      ? Number(variant.costo)
      : Number(product.costo || 0);

    const safeVarPrecioVenta = Number.isFinite(rawVarPrecioVenta) ? rawVarPrecioVenta : 0;
    const safeVarPrecioTecnico = Number.isFinite(rawVarPrecioTecnico) ? rawVarPrecioTecnico : 0;
    const safeVarCosto = Number.isFinite(rawVarCosto) ? rawVarCosto : 0;
    const safeVarStock = Number(variant.stock || 0);

    setCart(prev => {
      const existing = prev.find(i =>
        !i.es_insumo &&
        !i.es_regalia &&
        i.type === 'variant' &&
        i.id === Number(product.id) &&
        (i.id_variante ?? null) === varId
      );
      if (existing) {
        if (existing.cantidad + qty > existing.stock) {
          showToast("Stock insuficiente");
          return prev;
        }
        return prev.map(i => {
          if (i.id_cart === existing.id_cart) {
            const nuevaCant = i.cantidad + qty;
            const pFinalNum = Number(i.precio_final) || 0;
            return { ...i, cantidad: nuevaCant, subtotal: nuevaCant * pFinalNum };
          }
          return i;
        });
      }

      const usarTecnico = Boolean(product.aplica_tecnico && globalWholesale);
      const pFinal = usarTecnico ? safeVarPrecioTecnico : safeVarPrecioVenta;
      
      const newItem: CartItem = {
        id_cart: Math.random().toString(36).substring(7),
        type: 'variant',
        id: Number(product.id),
        id_variante: varId,
        codigo: variant.codigo_barras || product.codigo || '',
        nombre: `${product.nombre} - ${variant.nombre_variante}`,
        cantidad: qty,
        precio_venta: safeVarPrecioVenta,
        precio_tecnico: safeVarPrecioTecnico,
        aplica_tecnico: Boolean(product.aplica_tecnico),
        usar_precio_tecnico: usarTecnico,
        precio_final: pFinal,
        subtotal: pFinal * qty,
        stock: safeVarStock,
        costo: safeVarCosto,
        aplica_regalia: Boolean(product.aplica_regalia),
        solicitar_identificador: Boolean(product.solicitar_identificador),
        dias_garantia: Number(product.dias_garantia || 0),
        politicas_garantia_categoria: product.politicas_garantia_categoria || ''
      };
      return [...prev, newItem];
    });

    setIsVariantModalOpen(false);
    setVariantProductSelection(null);
    setVariantSelectionMode('sale');
    setVariantSearchTerm("");

    if ((product.dias_garantia || 0) > 0 && client.nombre === "Consumidor Final") {
      setTimeout(() => {
        setIsClientSearchOpen(true);
        performClientSearch("");
      }, 150);
    } else {
      scannerRef.current?.focus();
    }
  };

  const removeFromCart = (id_cart: string) => {
    setCart(prev => {
      const itemToRemove = prev.find(i => i.id_cart === id_cart);
      if (itemToRemove && itemToRemove.type === 'service' && itemToRemove.nombre.includes('[TALLER]')) {
        // Si borramos la orden de taller, borrar también todos los insumos y limpiar linkedOrder
        setLinkedOrder(null);
        return prev.filter(i => i.id_cart !== id_cart && !i.es_insumo);
      }
      return prev.filter(i => i.id_cart !== id_cart);
    });
  };

  const toggleRegalia = (id_cart: string) => {
    setCart(prev => prev.map(item => {
      if (item.id_cart === id_cart && item.type !== 'service' && !item.es_insumo) {
        const isNowRegalia = !item.es_regalia;
        return {
          ...item,
          es_regalia: isNowRegalia,
          precio_final: isNowRegalia ? 0 : (item.usar_precio_tecnico ? item.precio_tecnico : item.precio_venta),
          subtotal: isNowRegalia ? 0 : (item.usar_precio_tecnico ? item.precio_tecnico : item.precio_venta) * item.cantidad
        };
      }
      return item;
    }));
  };

  const updateCartQty = (id_cart: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id_cart === id_cart) {
        const newQty = item.cantidad + delta;
        if (newQty < 1) return item;
        if (newQty > item.stock && item.type !== 'service') {
          showToast("Stock insuficiente");
          return item;
        }
        const pFinalNum = Number(item.precio_final) || 0;
        return { ...item, cantidad: newQty, subtotal: newQty * pFinalNum };
      }
      return item;
    }));
  };

  const toggleItemWholesale = (id_cart: string) => {
    setCart(prev => prev.map(item => {
      if (item.id_cart === id_cart && item.aplica_tecnico) {
        const newVal = !item.usar_precio_tecnico;
        const pFinal = newVal ? item.precio_tecnico : item.precio_venta;
        return { ...item, usar_precio_tecnico: newVal, precio_final: pFinal, subtotal: pFinal * item.cantidad };
      }
      return item;
    }));
  };

  const updateCartPrice = (id_cart: string, newPrice: string) => {
    // Check if modifying taller item
    setCart(prev => {
      const item = prev.find(i => i.id_cart === id_cart);
      const numVal = parseFloat(newPrice);
      const validNum = isNaN(numVal) ? 0 : numVal;
      
      if (item?.type === 'service' && item.nombre.includes('[TALLER]') && linkedOrder) {
        const totalInsumosCost = prev.filter(i => i.es_insumo).reduce((sum, it) => sum + (it.costo || 0) * it.cantidad, 0);
        setLinkedOrder((current: any) => current ? { ...current, costo: validNum + totalInsumosCost } : null);
      }
      return prev.map(item => {
        if (item.id_cart === id_cart) {
          return { ...item, precio_final: newPrice, subtotal: validNum * item.cantidad };
        }
        return item;
      });
    });
  };


  const validateCartPriceOnBlur = (id_cart: string) => {
    setCart(prev => prev.map(item => {
      if (item.id_cart === id_cart) {
        let currentPrice = Number(item.precio_final);
        if (isNaN(currentPrice)) currentPrice = 0;
        
        const itemCosto = item.costo || 0;
        
        if (item.type !== 'service' && !item.es_regalia && !item.es_insumo && currentPrice < itemCosto) {
          showToast(`El precio no puede ser menor al costo de compra (L. ${itemCosto.toFixed(2)})`);
          const defaultPrice = item.usar_precio_tecnico ? item.precio_tecnico : item.precio_venta;
          return { ...item, precio_final: defaultPrice, subtotal: defaultPrice * item.cantidad };
        } else {
          // Asegurar que si dejaron vacío o pusieron texto raro, se formatee bien al salir
          return { ...item, precio_final: currentPrice, subtotal: currentPrice * item.cantidad };
        }
      }
      return item;
    }));
  };

  // Manejo del Scanner Automático
  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    setBarcodeInput(""); // Limpiar inmediatamente para el siguiente escaneo

    const res = await searchPOSProduct(Number(activeStoreId), code);
    if (res.success && res.data && res.data.length > 0) {
      // Buscar el match exacto en todo el array devuelto (incluye compatibilidad Knijico 13 dígitos 000 / 700)
      const isKnijicoCodeMatch = (item: any, inputCode: string) => {
        if (!item || !inputCode) return false;
        const ic = inputCode.toLowerCase();
        if (item.codigo?.toLowerCase() === ic || item.codigo_oficial?.toLowerCase() === ic) return true;
        if (item.type === 'knijico') {
          if (/^000\d{10}$/.test(inputCode) && (item.codigo === '7' + inputCode.substring(1) || item.codigo_oficial === '7' + inputCode.substring(1))) return true;
          if (/^7\d{12}$/.test(inputCode) && (item.codigo === '0' + inputCode.substring(1) || item.codigo_oficial === '0' + inputCode.substring(1))) return true;
        }
        return false;
      };

      const isExactCodeMatch = (item: any, inputCode: string) => {
        if (!item || !inputCode) return false;
        const ic = inputCode.toLowerCase();
        if (item.codigo?.toLowerCase() === ic) return true;
        if (item.type === 'standard' && (ic === `prd-${item.id}` || ic === `prd${item.id}`)) return true;
        if (item.type === 'variant' && (ic === `var-${item.id_variante}` || ic === `var${item.id_variante}`)) return true;
        return isKnijicoCodeMatch(item, inputCode);
      };

      const exactMatch = res.data.find((p: any) => isExactCodeMatch(p, code));
      const prod = exactMatch || res.data[0];

      if (isExactCodeMatch(prod, code)) {
        // Coincidencia exacta por escaneo de código de barras: agregar directamente al carrito (bypass del modal de variantes)
        addToCart(prod, 1, true);
      } else {
        // No fue match exacto de código, abrir manual search
        setManualSearchTerm(code);
        setManualSearchResults(res.data);
        setIsManualSearchOpen(true);
      }
    } else {
      showToast("Producto no encontrado");
    }
  };

  // Búsqueda Manual (con Debounce)
  const executeManualSearch = async (term: string, catId?: string) => {
    term = term.replace(/PRD'/ig, "PRD-");
    const currentCatId = catId !== undefined ? catId : searchCategoryFilter;
    if (term.length === 1 && currentCatId === "ALL") {
      setManualSearchResults([]);
      return;
    }
    setIsSearchingManual(true);
    
    const catParam = currentCatId !== "ALL" ? Number(currentCatId) : undefined;
    const res = await searchPOSProduct(Number(activeStoreId), term, catParam);
    
    setIsSearchingManual(false);
    if (res.success) {
      setManualSearchResults(res.data || []);
    } else {
      console.error("Error search:", res.error);
      showToast("Error en búsqueda: " + res.error);
    }
  };

  const handleManualSearchInput = (term: string, catId?: string) => {
    setManualSearchTerm(term);
    if (manualSearchTimeout.current) clearTimeout(manualSearchTimeout.current);
    manualSearchTimeout.current = setTimeout(() => {
      executeManualSearch(term, catId);
    }, 300);
  };

  const performManualSearch = (term: string, catId?: string, immediate = true) => {
    setManualSearchTerm(term);
    if (manualSearchTimeout.current) clearTimeout(manualSearchTimeout.current);
    if (immediate) {
      executeManualSearch(term, catId);
    } else {
      manualSearchTimeout.current = setTimeout(() => {
        executeManualSearch(term, catId);
      }, 300);
    }
  };

  // Clientes (con Debounce)
  const executeClientSearch = async (term: string) => {
    setIsSearchingClients(true);
    const res = await searchPOSClients(term);
    setIsSearchingClients(false);
    if (res.success && res.data) {
      setClientSearchResults(res.data);
    }
  };

  const handleClientSearchInput = (term: string) => {
    setClientSearchTerm(term);
    if (clientSearchTimeout.current) clearTimeout(clientSearchTimeout.current);
    clientSearchTimeout.current = setTimeout(() => {
      executeClientSearch(term);
    }, 300);
  };

  const performClientSearch = (term: string, immediate = true) => {
    setClientSearchTerm(term);
    if (clientSearchTimeout.current) clearTimeout(clientSearchTimeout.current);
    if (immediate) {
      executeClientSearch(term);
    } else {
      clientSearchTimeout.current = setTimeout(() => {
        executeClientSearch(term);
      }, 300);
    }
  };

  // Órdenes
  const loadPendingOrders = async () => {
    if (!activeStoreId) return;
    setIsSearchingOrders(true);
    const res = await getPendingOrders(Number(activeStoreId));
    if (res.success && res.data) {
      setPendingOrders(res.data);
    }
    setIsSearchingOrders(false);
  };

  const performOrderSearch = async (term: string) => {
    setOrderSearchTerm(term);
    if (!activeStoreId) return;
    
    if (!term.trim()) {
      return loadPendingOrders(); // Si se vacía, volver a pendientes
    }

    setIsSearchingOrders(true);
    const res = await searchAllOrders(Number(activeStoreId), term);
    setIsSearchingOrders(false);
    if (res.success && res.data) {
      setPendingOrders(res.data);
    }
  };

  // Regalías
  const openRegaliaModal = async (id_cart: string) => {
    setParentCartIdForRegalia(id_cart);
    setRegaliaSearchTerm("");
    setActiveRegaliaTab("TODAS");
    setIsRegaliaModalOpen(true);
    setIsSearchingRegalias(true);
    const res = await searchRegalias(Number(activeStoreId), "");
    setIsSearchingRegalias(false);
    if (res.success && res.data) {
      setRegaliaSearchResults(res.data);
    }
  };

  const performRegaliaSearch = async (term: string) => {
    setRegaliaSearchTerm(term);
    setIsSearchingRegalias(true);
    const res = await searchRegalias(Number(activeStoreId), term);
    setIsSearchingRegalias(false);
    if (res.success && res.data) {
      setRegaliaSearchResults(res.data);
    }
  };

  const addRegaliaToCart = (product: any) => {
    if (!parentCartIdForRegalia) return;
    
    // Add to cart with zero price, referencing parent
    const newItem: CartItem = {
      id_cart: Math.random().toString(36).substring(7),
      type: product.type,
      id: product.id,
      codigo: product.codigo,
      nombre: product.nombre,
      cantidad: 1,
      precio_venta: 0,
      precio_tecnico: 0,
      aplica_tecnico: false,
      usar_precio_tecnico: false,
      precio_final: 0,
      subtotal: 0,
      stock: product.stock || 0,
      costo: product.costo || 0,
      es_regalia: true,
      regalia_de_id: parentCartIdForRegalia
    };
    
    setCart(prev => [...prev, newItem]);
    setIsRegaliaModalOpen(false);
    setParentCartIdForRegalia(null);
    scannerRef.current?.focus();
  };

  const addInsumoToCart = (product: any, variant?: any, forceParent: boolean = false) => {
    if (!variant && !forceParent && product.es_variable) {
      setVariantSelectionMode('insumo');
      setVariantProductSelection(product);
      setVariantSearchTerm("");
      setIsVariantModalOpen(true);
      setIsManualSearchOpen(false);
      return;
    }

    const itemType: CartItem['type'] = variant ? 'variant' : (product.type as CartItem['type']);
    const itemId = Number(product.id);
    const itemVariantId: number | null = variant
      ? Number(variant.id_variante)
      : (itemType === 'variant' && product.id_variante ? Number(product.id_variante) : null);
    const itemCodigo = variant ? (variant.codigo_barras || product.codigo || '') : (product.codigo || '');
    const itemNombre = variant ? `${product.nombre} - ${variant.nombre_variante}` : product.nombre;
    const itemStock = Number(variant ? (variant.stock || 0) : (product.stock || 0));
    const rawItemCost = variant
      ? (variant.costo != null && Number(variant.costo) > 0 ? Number(variant.costo) : Number(product.costo || 0))
      : Number(product.costo || 0);
    const safeItemCost = Number.isFinite(rawItemCost) ? rawItemCost : 0;

    if (!product.es_servicio && itemStock < 1) {
      showToast("No puedes agregar un repuesto agotado (Stock: 0).");
      return;
    }

    setCart(prev => {
      const existingIdx = prev.findIndex(i =>
        Boolean(i.es_insumo) &&
        i.type === itemType &&
        i.id === itemId &&
        (i.id_variante ?? null) === itemVariantId
      );

      if (existingIdx !== -1) {
        const existing = prev[existingIdx];
        if (!product.es_servicio && existing.cantidad + 1 > existing.stock) {
          showToast("Stock insuficiente para agregar otro insumo igual.");
          return prev;
        }
        return prev.map((i, idx) =>
          idx === existingIdx
            ? { ...i, cantidad: i.cantidad + 1, subtotal: (i.cantidad + 1) * Number(i.precio_final || 0) }
            : i
        );
      }

      const newItem: CartItem = {
        id_cart: Math.random().toString(36).substring(7),
        type: itemType,
        id: itemId,
        id_variante: itemVariantId,
        codigo: itemCodigo,
        nombre: `[INSUMO TALLER] ${itemNombre}`,
        cantidad: 1,
        precio_venta: 0,
        precio_tecnico: 0,
        aplica_tecnico: false,
        usar_precio_tecnico: false,
        precio_final: 0,
        subtotal: 0,
        stock: itemStock,
        costo: safeItemCost,
        es_insumo: true
      };
      return [...prev, newItem];
    });

    setIsManualSearchOpen(false);
    setIsVariantModalOpen(false);
    setVariantProductSelection(null);
    setVariantSelectionMode('sale');
    setVariantSearchTerm("");
    scannerRef.current?.focus();
  };

  const handleQuickOrderSubmit = async () => {
    if (!quickOrderInput.trim() || !activeStoreId) return;
    const term = quickOrderInput.trim();
    
    // Primero, si es un número, intentar buscar por ID exacto en las pendientes
    const res = await searchAllOrders(Number(activeStoreId), term);
    
    // Buscar coincidencia exacta por ID
    const exactMatch = res.data?.find((o: any) => o.id_orden.toString() === term);

    if (exactMatch) {
       // Llamamos a linkOrderToCart para que abra el Asistente de Insumos automáticamente
       linkOrderToCart(exactMatch);
       setQuickOrderInput("");
    } else {
       // Abrir modal con los resultados
       setOrderSearchTerm(term);
       setPendingOrders(res?.data || []);
       setIsOrderLinkOpen(true);
       setQuickOrderInput("");
    }
  };

  const linkOrderToCart = (o: any) => {
    // Validar que no haya ya otra orden en el carrito
    const hasOrder = cart.some(item => item.type === 'service' && item.nombre.includes('[TALLER]'));
    if (hasOrder) {
      showToast("Ya hay una orden de taller en el carrito. Cobre esa orden antes de agregar otra.", "warning");
      return;
    }

    setCurrentLinkingOrder(o);
    setInsumosList([]);
    setInsumoSearchTerm("");
    setIsOrderLinkOpen(false);
    setIsOrderInsumoModalOpen(true);
    // Enfocar el input de insumo en el siguiente ciclo
    setTimeout(() => insumoScannerRef.current?.focus(), 100);
  };

  const confirmOrderLink = () => {
    if (!currentLinkingOrder) return;
    const o = currentLinkingOrder;
    setLinkedOrder(o);
    
    // Auto-asignar el cliente de la orden si tiene uno asociado
    if (o.id_cliente && o.cliente && o.cliente !== "Consumidor Final") {
      setClient({
        id: o.id_cliente,
        type: 'cliente',
        nombre: o.cliente,
        identidad: o.clienteIdentidad || ''
      });
    }

    // Crear el item de la orden
    const orderItem: CartItem = {
      id_cart: Math.random().toString(36).substring(7),
      type: 'service',
      id: o.id_orden, // id de la orden
      codigo: `ORD-${o.id_orden}`,
      nombre: `[TALLER] Reparación ${o.equipo}`,
      cantidad: 1,
      precio_venta: o.costo,
      precio_tecnico: o.costo,
      aplica_tecnico: false,
      usar_precio_tecnico: false,
      precio_final: o.costo,
      subtotal: o.costo,
      stock: 999,
      costo: 0,
      trabajo_realizado: o.trabajo_realizado // Guardamos esto para poder editarlo después
    };

    // Añadir la orden y todos los insumos escaneados al carrito
    setCart(prev => [
      ...prev.filter(i => i.type !== 'service' || i.id !== o.id_orden), 
      orderItem,
      ...insumosList
    ]);
    
    setIsOrderInsumoModalOpen(false);
    setCurrentLinkingOrder(null);
    setInsumosList([]);
    scannerRef.current?.focus();
  };

  const handleInsumoScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = insumoSearchTerm.trim();
    if (!code) return;
    setInsumoSearchTerm("");

    setIsInsumoSearching(true);
    const res = await searchPOSProduct(Number(activeStoreId), code);
    setIsInsumoSearching(false);

    if (res.success && res.data && res.data.length > 0) {
      // Buscar el match exacto en todo el array devuelto (incluye compatibilidad Knijico 13 dígitos 000 / 700)
      const isKnijicoCodeMatch = (item: any, inputCode: string) => {
        if (!item || !inputCode) return false;
        const ic = inputCode.toLowerCase();
        if (item.codigo?.toLowerCase() === ic || item.codigo_oficial?.toLowerCase() === ic) return true;
        if (item.type === 'knijico') {
          if (/^000\d{10}$/.test(inputCode) && (item.codigo === '7' + inputCode.substring(1) || item.codigo_oficial === '7' + inputCode.substring(1))) return true;
          if (/^7\d{12}$/.test(inputCode) && (item.codigo === '0' + inputCode.substring(1) || item.codigo_oficial === '0' + inputCode.substring(1))) return true;
        }
        return false;
      };

      const isExactInsumoMatch = (item: any, inputCode: string) => {
        if (!item || !inputCode) return false;
        const ic = inputCode.toLowerCase();
        if (item.codigo?.toLowerCase() === ic) return true;
        if (item.type === 'standard' && (ic === `prd-${item.id}` || ic === `prd${item.id}`)) return true;
        if (item.type === 'variant' && (ic === `var-${item.id_variante}` || ic === `var${item.id_variante}`)) return true;
        return isKnijicoCodeMatch(item, inputCode);
      };

      const exactMatch = res.data.find((p: any) => isExactInsumoMatch(p, code));
      const prod: any = exactMatch || res.data[0];

      if (isExactInsumoMatch(prod, code)) {
        if (prod.es_variable && !prod.id_variante) {
          showToast("Producto con variantes: escanea el código de barras de la variante específica o agrégala desde Búsqueda Manual.", "warning");
          return;
        }
        if (!prod.es_servicio && Number(prod.stock || 0) < 1) {
          showToast("No puedes agregar un repuesto agotado (Stock: 0).");
          return;
        }

        const itemType = prod.type as CartItem['type'];
        const itemId = Number(prod.id);
        const itemVariantId: number | null =
          itemType === 'variant' && prod.id_variante ? Number(prod.id_variante) : null;
        const rawCost = Number(prod.costo || 0);
        const safeCost = Number.isFinite(rawCost) ? rawCost : 0;
        const safeStock = Number(prod.stock || 0);

        setInsumosList(prev => {
          const existingIdx = prev.findIndex(i =>
            i.type === itemType &&
            i.id === itemId &&
            (i.id_variante ?? null) === itemVariantId
          );

          if (existingIdx !== -1) {
            const existing = prev[existingIdx];
            if (!prod.es_servicio && existing.cantidad + 1 > existing.stock) {
              showToast("Stock insuficiente para agregar otra unidad de este repuesto.");
              return prev;
            }
            return prev.map((i, idx) =>
              idx === existingIdx
                ? { ...i, cantidad: i.cantidad + 1, subtotal: (i.cantidad + 1) * Number(i.precio_final || 0) }
                : i
            );
          }

          const newInsumo: CartItem = {
            id_cart: Math.random().toString(36).substring(7),
            type: itemType,
            id: itemId,
            id_variante: itemVariantId,
            codigo: prod.codigo || '',
            nombre: `[INSUMO TALLER] ${prod.nombre}`,
            cantidad: 1,
            precio_venta: safeCost,
            precio_tecnico: safeCost,
            aplica_tecnico: false,
            usar_precio_tecnico: false,
            precio_final: safeCost,
            subtotal: safeCost,
            stock: safeStock,
            costo: safeCost,
            es_insumo: true
          };
          return [newInsumo, ...prev];
        });
        insumoScannerRef.current?.focus();
      } else {
        showToast("El código escaneado no coincide exactamente. Use búsqueda manual si es necesario.");
      }
    } else {
      showToast("No se encontró el repuesto en el inventario.");
    }
  };

  const handleContextMenu = (e: React.MouseEvent, item: CartItem) => {
    // Solo permitir edición en órdenes de taller
    if (item.type === 'service' && item.nombre.includes('[TALLER]')) {
      e.preventDefault();
      setSelectedItemForEdit(item);
      setTrabajoEditText(item.trabajo_realizado || "");
      setIsTrabajoEditModalOpen(true);
    }
  };

  const handleSaveTrabajo = async () => {
    if (!selectedItemForEdit) return;
    setIsSavingTrabajo(true);
    
    // El id del CartItem en órdenes de taller es el id_orden
    const res = await updateOrderTrabajoRealizado(selectedItemForEdit.id, trabajoEditText);
    
    setIsSavingTrabajo(false);
    
    if (res.success) {
      // Actualizar en el carrito
      setCart(prev => prev.map(item => {
        if (item.id_cart === selectedItemForEdit.id_cart) {
          return { ...item, trabajo_realizado: trabajoEditText };
        }
        return item;
      }));
      setIsTrabajoEditModalOpen(false);
      setSelectedItemForEdit(null);
    } else {
      showToast("Error al actualizar: " + res.error);
    }
  };

  // Servicio Rápido
  const openFastService = () => {
    setFastServiceDesc("");
    setFastServicePrice("");
    setFastServiceCost("");
    setIsFastServiceOpen(true);
  };

  const confirmFastService = () => {
    const desc = fastServiceDesc.trim();
    if (!desc) return showToast("Ingrese una descripción");
    const price = Number(fastServicePrice);
    if (price < 0) return showToast("Precio inválido");
    const cost = Number(fastServiceCost);
    if (cost < 0) return showToast("Costo inválido");

    const newItem: CartItem = {
      id_cart: Math.random().toString(36).substring(7),
      type: 'service',
      id: 0,
      codigo: 'SRV',
      nombre: `[SERVICIO] ${desc}`,
      cantidad: 1,
      precio_venta: price,
      precio_tecnico: price,
      aplica_tecnico: false,
      usar_precio_tecnico: false,
      precio_final: price,
      subtotal: price,
      stock: 999,
      costo: cost,
      es_servicio: true
    };
    setCart(prev => [...prev, newItem]);
    setIsFastServiceOpen(false);
    scannerRef.current?.focus();
  };

  const confirmCatalogService = () => {
    const cost = Number(catalogServiceCost) || 0;
    const price = Number(catalogServicePrice) || 0;
    const desc = catalogServiceDesc.trim() ? `${catalogServiceProduct.nombre} - ${catalogServiceDesc}` : catalogServiceProduct.nombre;

    const newItem: CartItem = {
      id_cart: Math.random().toString(36).substring(7),
      type: 'service', // Lo mandamos como service para procesarlo con ese costo libre
      id: catalogServiceProduct.id, // Pero conservamos su ID para descontar/asociar si se necesitara (aunque type service asume no kardex)
      codigo: catalogServiceProduct.codigo,
      nombre: desc,
      cantidad: 1,
      precio_venta: price,
      precio_tecnico: price,
      aplica_tecnico: false,
      usar_precio_tecnico: false,
      precio_final: price,
      subtotal: price,
      stock: 999, // Bypass stock
      costo: cost,
      es_servicio: true
    };
    setCart(prev => [...prev, newItem]);
    setIsCatalogServiceOpen(false);
    setCatalogServiceProduct(null);
    scannerRef.current?.focus();
  };

  // Checkout
  const handleCheckout = async () => {
    if (cart.length === 0) return showToast("El carrito está vacío");
    if (!activeStoreId) return showToast("Seleccione una tienda primero");
    
    // Validar venta al crédito
    if (paymentMethod === 'Credito' && client.nombre === "Consumidor Final") {
      showToast("Es obligatorio asignar un cliente específico para ventas al crédito.");
      setIsClientSearchOpen(true);
      performClientSearch("");
      return;
    }

    // Validar venta con pago mixto
    if (paymentMethod === 'Mixto') {
      const totalVenta = cart.reduce((acc, item) => acc + item.subtotal, 0);
      if (totalVenta <= 0) {
        showToast("El total de la venta debe ser mayor a 0", "error");
        return;
      }
      const eMixto = Number(pagosMixtos.efectivo) || 0;
      const tMixto = Number(pagosMixtos.tarjeta) || 0;
      const trMixto = Number(pagosMixtos.transferencia) || 0;
      const totalIng = eMixto + tMixto + trMixto;
      if (totalIng < totalVenta) {
        showToast(`Falta cubrir L. ${(totalVenta - totalIng).toFixed(2)} para completar el pago`, "error");
        return;
      }
      const cambio = Math.max(0, totalIng - totalVenta);
      if (cambio > eMixto) {
        showToast(`El vuelto (L. ${cambio.toFixed(2)}) supera el efectivo entregado (L. ${eMixto.toFixed(2)}). No se puede dar cambio de tarjeta o transferencia.`, "error");
        return;
      }
    }

    // Verificar si hay garantía sin cliente asignado
    const hasWarrantyItems = cart.some(i => (i.dias_garantia || 0) > 0);
    if (hasWarrantyItems && client.nombre === "Consumidor Final") {
      showToast("Debe asignar un cliente a esta venta para registrar la garantía.");
      setIsClientSearchOpen(true);
      performClientSearch("");
      return;
    }

    // Verificar si hay productos que requieren IMEI
    const itemsQueNecesitanIMEI = cart.filter(i => i.solicitar_identificador && !i.es_insumo && !i.es_regalia);
    if (itemsQueNecesitanIMEI.length > 0) {
      setImeiItems(itemsQueNecesitanIMEI);
      setImeiInputs({});
      setIsIMEIModalOpen(true);
      return;
    }
    
    setCheckoutPassword("");
    setIsCheckoutAuthOpen(true);
  };

  const confirmCheckout = async () => {
    if (!checkoutPassword) return showToast("Ingrese su PIN de cajero");
    setIsCheckoutAuthOpen(false);
    setIsProcessing(true);
    
    const totalVenta = cart.reduce((acc, item) => acc + item.subtotal, 0);
    const rec = Number(efectivoRecibido);
    const eMixto = Number(pagosMixtos.efectivo) || 0;
    const tMixto = Number(pagosMixtos.tarjeta) || 0;
    const trMixto = Number(pagosMixtos.transferencia) || 0;
    const totalIng = eMixto + tMixto + trMixto;
    const cambioCalc = paymentMethod === 'Mixto'
      ? Math.max(0, totalIng - totalVenta)
      : (paymentMethod === 'Efectivo' && rec > 0) ? Math.max(0, rec - totalVenta) : undefined;
    
    // Aplicar IMEIs capturados al carrito
    const cartWithImei = cart.map(item => ({
      ...item,
      imei: imeiInputs[item.id_cart] || item.imei || ''
    }));

    // Sanitizar payload para Server Action (Protección Vector 3: Evitar Error 413 Payload Too Large)
    // Se eliminan campos pesados como textos de políticas, configuraciones de UI e interfaces redundantes
    const sanitizedItems = cartWithImei.map(item => ({
      id_cart: item.id_cart,
      type: item.type,
      id: Number(item.id),
      id_variante: item.id_variante ? Number(item.id_variante) : undefined,
      nombre: String(item.nombre || '').slice(0, 150),
      cantidad: Number(item.cantidad),
      precio_final: Number(item.precio_final),
      costo: Number(item.costo || 0),
      subtotal: Number(item.subtotal),
      imei: item.imei ? String(item.imei).trim() : '',
      dias_garantia: Number(item.dias_garantia || 0),
      es_servicio: Boolean(item.es_servicio),
      es_regalia: Boolean(item.es_regalia),
      regalia_de_id: item.regalia_de_id
    }));
    
    const saleData = {
      storeId: Number(activeStoreId),
      passwordFirma: checkoutPassword,
      clientId: client.id,
      clientType: client.type,
      linkedOrderId: linkedOrder ? linkedOrder.id_orden : null,
      items: sanitizedItems,
      total: totalVenta,
      paymentMethod: paymentMethod,
      pagosMixtos: paymentMethod === 'Mixto' ? {
        efectivo: eMixto,
        tarjeta: tMixto,
        transferencia: trMixto
      } : undefined
    };

    const res = await processSale(saleData);
    setIsProcessing(false);

    if (res.success) {
      // Precalcular el costo total de los insumos
      let insumosTotal = 0;
      cartWithImei.forEach(i => {
        if (i.es_insumo || i.nombre.includes('[INSUMO')) {
          insumosTotal += i.subtotal;
        }
      });

      // Encontrar el indice del primer servicio de reparacion
      let primerReparacionIndex = cartWithImei.findIndex(i => i.type === 'service' && i.nombre.toUpperCase().includes('REPARACION'));
      if (primerReparacionIndex === -1) {
        primerReparacionIndex = cartWithImei.findIndex(i => i.type === 'service');
      }

      const mappedItems = cartWithImei.map((i, index) => {
        let subtotalRecibo = i.subtotal;
        let esInsumo = i.es_insumo || i.nombre.includes('[INSUMO');

        if (index === primerReparacionIndex) {
          subtotalRecibo += insumosTotal;
        } else if (esInsumo) {
          subtotalRecibo = 0;
        }

        let desc = i.nombre.replace('[INSUMO TALLER]', '').replace('[INSUMO]', '').trim();

        return {
          cantidad: i.cantidad,
          descripcion: desc,
          precio_unitario: i.precio_final,
          subtotal: subtotalRecibo,
          serial: i.imei ? `IMEI: ${i.imei}` : i.type === 'knijico' ? `IDP:${i.id}` : undefined,
          es_insumo: esInsumo
        };
      });

      // Prepare receipt data
      const isv = 0; // Calculo de ISV si aplicara
      const tallerCartItem = cartWithImei.find(
        i => i.type === 'service' && (i.nombre.includes('[TALLER]') || (linkedOrder && i.id === linkedOrder.id_orden))
      );
      const isEntregaTaller = Boolean(linkedOrder || tallerCartItem);

      const receipt = {
        type: isEntregaTaller ? ('entrega_taller' as const) : ('pos' as const),
        storeName: res.store?.Nombre || 'SAIRTECH',
        propietario: res.store?.propietario || '',
        rtn: res.store?.rtn || '',
        direccion: res.store?.Direccion || '',
        telefono: res.store?.Telefono || '',
        telefono_secundario: res.store?.telefono_secundario || '',
        facebook: res.store?.facebook || '',
        instagram: res.store?.instagram || '',
        ticketTitle: isEntregaTaller
          ? 'COMPROBANTE DE ENTREGA'
          : paymentMethod === 'Credito'
            ? 'PAGARÉ / VALE'
            : 'FACTURA POS',
        numeroOrden: isEntregaTaller
          ? (linkedOrder?.id_orden ?? tallerCartItem?.id)
          : res.data?.nuevaVenta?.id_venta,
        numeroVenta: isEntregaTaller ? res.data?.nuevaVenta?.id_venta : undefined,
        equipo: isEntregaTaller
          ? (linkedOrder?.equipo ||
              tallerCartItem?.nombre.replace(/^\[TALLER\]\s*Reparación\s*/i, '').trim() ||
              'Dispositivo')
          : undefined,
        imeiSerie: isEntregaTaller ? (linkedOrder?.imei_serie || 'N/A') : undefined,
        sintomas: isEntregaTaller ? linkedOrder?.problema : undefined,
        trabajoRealizado: isEntregaTaller
          ? (tallerCartItem?.trabajo_realizado || linkedOrder?.trabajo_realizado || '')
          : undefined,
        abonoPrevio: 0,
        fecha: new Date().toLocaleString('es-HN'),
        cajero: res.cashier || 'Cajero',
        cliente: (client.nombre && client.nombre !== 'Consumidor Final') ? client.nombre : (res.clientName || client.nombre),
        metodoPago: paymentMethod,
        pagosMixtos: paymentMethod === 'Mixto' ? {
          efectivo: eMixto,
          tarjeta: tMixto,
          transferencia: trMixto,
          cambio: cambioCalc
        } : undefined,
        items: mappedItems,
        subtotal: totalVenta - isv,
        isv: isv,
        total: totalVenta,
        montoRecibido: paymentMethod === 'Mixto' ? totalIng : (rec > 0 ? rec : undefined),
        cambio: cambioCalc,
        mensajeFinal: isEntregaTaller
          ? (res.store?.mensaje_ticket_taller || res.store?.mensaje_ticket_pos || '')
          : (res.store?.mensaje_ticket_pos || ''),
        // Extraemos solo los items que tienen garantía
        polizaItems: cartWithImei
          .filter(i => (i.dias_garantia || 0) > 0)
          .map(i => {
            const vencimiento = new Date();
            vencimiento.setDate(vencimiento.getDate() + (i.dias_garantia || 0));
            // Buscar el id_detalle generado para este ítem
            const detail = res.data?.createdDetails?.find((d: any) => d.cartId === i.id_cart);
            return {
              descripcion: i.nombre,
              imei: i.imei || 'N/A',
              dias_garantia: i.dias_garantia || 0,
              politica_categoria: i.politicas_garantia_categoria || res.store?.politicas_garantia || '',
              fecha_vencimiento: vencimiento.toLocaleDateString('es-HN'),
              id_detalle: detail?.id_detalle
            };
          })
      };
      
      setReceiptData(receipt);
      setIsReceiptModalOpen(true);

      // Clean up cart
      setCart([]);
      setClient({ id: 0, type: 'cliente', nombre: "Consumidor Final", identidad: "" });
      setLinkedOrder(null);
      setGlobalWholesale(false);
      setPaymentMethod("Efectivo");
      setEfectivoRecibido("");
      setPagosMixtos({ efectivo: "", tarjeta: "", transferencia: "" });
      scannerRef.current?.focus();
    } else {
      if (res.error?.includes("Caja Expirada")) {
        setIsCajaExpirada(true);
      } else {
        showToast("Error: " + res.error);
      }
    }
  };

  const totals = {
    items: cart.reduce((acc, item) => acc + item.cantidad, 0),
    total: cart.reduce((acc, item) => acc + item.subtotal, 0)
  };

  const efectivoMixto = Number(pagosMixtos.efectivo) || 0;
  const tarjetaMixto = Number(pagosMixtos.tarjeta) || 0;
  const transferenciaMixto = Number(pagosMixtos.transferencia) || 0;
  const totalIngresadoMixto = efectivoMixto + tarjetaMixto + transferenciaMixto;
  const restanteMixto = Math.max(0, totals.total - totalIngresadoMixto);
  const cambioMixto = Math.max(0, totalIngresadoMixto - totals.total);
  const isVueltoExcedidoMixto = paymentMethod === 'Mixto' && cambioMixto > efectivoMixto;
  const isMixtoCompleto = paymentMethod === 'Mixto' && totals.total > 0 && totalIngresadoMixto >= totals.total && !isVueltoExcedidoMixto;

  return (
    <div className="flex flex-col lg:flex-row gap-6 lg:p-6 lg:h-[calc(100vh-80px)] lg:overflow-hidden relative h-auto overflow-y-auto p-4 w-full">
      
      {/* OVERLAY CAJA NO ABIERTA */}
      {hasActiveCaja === false && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <div className="glass-panel p-10 rounded-3xl w-full max-w-md text-center border-orange-500/30 shadow-[0_0_50px_rgba(249,115,22,0.15)] bg-white/90 dark:bg-slate-900/90 relative overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
            
            <div className="w-20 h-20 bg-orange-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-orange-500/20">
              <AlertTriangle size={40} className="text-orange-500" />
            </div>
            
            <h2 className="text-2xl font-black text-foreground mb-4">Caja Cerrada</h2>
            <p className="text-foreground-muted mb-8 text-sm leading-relaxed">
              Para poder registrar ventas y facturar, necesitas aperturar el turno de caja primero. Ingresa tu fondo inicial para comenzar.
            </p>
            
            <button 
              onClick={() => router.push('/caja')}
              className="w-full py-4 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold uppercase tracking-wider transition-colors shadow-lg flex justify-center items-center gap-2"
            >
              Ir a Control de Caja
            </button>
          </div>
        </div>
      )}

      {/* OVERLAY CAJA EXPIRADA */}
      {isCajaExpirada && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <div className="glass-panel p-10 rounded-3xl w-full max-w-md text-center border-rose-500/30 shadow-[0_0_50px_rgba(244,63,94,0.15)] bg-white/90 dark:bg-slate-900/90 relative overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
            
            <div className="w-20 h-20 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-rose-500/20">
              <AlertTriangle size={40} className="text-rose-500" />
            </div>
            
            <h2 className="text-2xl font-black text-foreground mb-4">Cierre de Caja Pendiente</h2>
            <p className="text-foreground-muted mb-8 text-sm leading-relaxed">
              La caja actual pertenece a un día anterior. Por razones de control financiero, debes realizar el <strong>Cierre de Caja</strong> pendiente antes de poder facturar hoy.
            </p>
            
            <button 
              onClick={() => router.push('/caja')}
              className="w-full py-4 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-bold uppercase tracking-wider transition-colors shadow-lg flex justify-center items-center gap-2"
            >
              Realizar Cierre de Caja
            </button>
          </div>
        </div>
      )}

      {/* PANEL IZQUIERDO: ACCIONES */}
      <div className="w-full lg:w-1/3 flex flex-col gap-4">
        
        {/* Lector Principal */}
        <div className="glass-panel p-6 rounded-2xl shadow-xl shadow-cyan-900/10 border-t-4 border-cyan-500 bg-gradient-to-br from-white to-cyan-50 dark:from-slate-900 dark:to-cyan-950/20 relative overflow-hidden">
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2 mb-4">
            <ScanLine size={24} className="text-cyan-500" />
            Lector Automático
          </h2>
          <form onSubmit={handleBarcodeSubmit}>
            <div className="relative">
              <input 
                ref={scannerRef}
                type="text" 
                value={barcodeInput}
                onChange={e => setBarcodeInput(e.target.value)}
                placeholder="Escanea el código de barras aquí..."
                className="w-full bg-white dark:bg-black/40 border-2 border-cyan-500/30 rounded-xl px-4 pr-12 py-3.5 text-base font-bold text-foreground focus:outline-none focus:border-cyan-500 shadow-inner"
              />
              <ScanLine className="absolute right-4 top-3.5 text-cyan-500" size={24} />
            </div>
          </form>
          <div className="mt-4 flex gap-2">
            <button 
              onClick={() => { setIsManualSearchOpen(true); performManualSearch(""); }}
              className="flex-1 flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 dark:bg-white/10 dark:hover:bg-white/20 text-white py-3 rounded-xl font-medium transition-colors"
            >
              <PackageSearch size={18} /> Buscar Manual
            </button>
          </div>
        </div>

        {/* Cliente */}
        <div className="glass-panel p-5 rounded-2xl border border-[var(--surface-border)]">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-foreground flex items-center gap-2"><User size={18} className="text-emerald-500"/> Cliente Asignado</h3>
            <div className="flex items-center gap-1.5">
              <button 
                type="button" 
                onClick={() => setIsCreatingClient(true)} 
                className="text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-1.5 rounded-lg hover:bg-emerald-500/20 transition-colors font-bold flex items-center gap-1"
                title="Crear y asignar nuevo cliente"
              >
                <Plus size={13} /> Nuevo
              </button>
              <button 
                type="button" 
                onClick={() => { setIsClientSearchOpen(true); performClientSearch(""); }} 
                className="text-xs bg-slate-200 dark:bg-slate-800 text-foreground px-3 py-1.5 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors font-bold"
              >
                Buscar
              </button>
            </div>
          </div>
          <div className="bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-xl p-3 flex items-center gap-3">
            <div className="bg-emerald-100 dark:bg-emerald-900/40 p-2 rounded-lg text-emerald-600">
              <User size={20} />
            </div>
            <div>
              <p className="font-bold text-foreground text-sm">{client.nombre}</p>
              <p className="text-xs text-foreground-muted">{client.identidad || "Sin identidad"}</p>
            </div>
          </div>
        </div>

        {/* Taller / Ordenes */}
        <div className="glass-panel p-5 rounded-2xl border border-[var(--surface-border)]">
           <h3 className="font-bold text-foreground flex items-center gap-2 mb-3"><Wrench size={18} className="text-orange-500"/> Taller y Servicios</h3>
           
           {linkedOrder ? (
             <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-500/30 rounded-xl p-3 flex items-center justify-between mb-3">
               <div>
                 <p className="font-bold text-orange-700 dark:text-orange-400 text-sm">Orden #{linkedOrder.id_orden} Vinculada</p>
                 <p className="text-xs text-foreground-muted">{linkedOrder.equipo} - L. {linkedOrder.costo}</p>
               </div>
               <button onClick={() => {
                 setLinkedOrder(null);
                 setCart(prev => prev.filter(i => i.id !== linkedOrder.id_orden || i.type !== 'service'));
               }} className="p-2 hover:bg-red-500/10 rounded-lg text-red-500 transition-colors"><Trash2 size={16}/></button>
             </div>
           ) : (
             <div className="flex gap-2 mb-3">
               <input 
                 type="text" 
                 value={quickOrderInput}
                 onChange={e => setQuickOrderInput(e.target.value)}
                 onKeyDown={e => { if (e.key === 'Enter') handleQuickOrderSubmit(); }}
                 placeholder="ID de Orden..."
                 className="w-1/2 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-orange-500"
               />
               <button onClick={() => { loadPendingOrders(); setOrderSearchTerm(""); setIsOrderLinkOpen(true); }} className="w-1/2 flex justify-center items-center gap-2 bg-orange-600/10 text-orange-600 dark:text-orange-400 border border-orange-600/20 rounded-lg px-3 py-2 text-sm font-bold hover:bg-orange-600 hover:text-white transition-colors">
                 <Search size={16}/> Buscar
               </button>
             </div>
           )}

           <button onClick={openFastService} className="w-full flex items-center justify-center gap-2 bg-[var(--surface-border)] hover:bg-black/10 dark:hover:bg-white/10 text-foreground py-2.5 rounded-lg text-sm font-medium transition-colors">
             <Plus size={16} /> Agregar Servicio Rápido
           </button>
        </div>

        {/* UTILIDADES Y HERRAMIENTAS POS */}
        <div className="glass-panel p-5 rounded-2xl border border-[var(--surface-border)]">
          <h3 className="font-bold text-foreground flex items-center gap-2 mb-3">
            <Sparkles size={18} className="text-purple-500"/> Utilidades y Servicios
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setIsCrearCuentaModalOpen(true)}
              className="flex flex-col items-center justify-center text-center p-3 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 font-bold transition-all shadow-sm hover:shadow group cursor-pointer"
              title="Crear cuenta/correo para cliente e imprimir comprobante térmico"
            >
              <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
                <Mail size={16} />
              </div>
              <span className="text-xs leading-tight">Crear Cuenta / Correo</span>
              <span className="text-[10px] text-foreground-muted font-normal mt-0.5">Ticket de clave</span>
            </button>

            <button
              type="button"
              onClick={handleOpenTarjetaPresentacion}
              disabled={isLoadingTarjeta}
              className="flex flex-col items-center justify-center text-center p-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-bold transition-all shadow-sm hover:shadow group cursor-pointer disabled:opacity-50"
              title="Imprimir ticket térmico con tarjeta de presentación y servicios de la empresa"
            >
              <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
                <Contact size={16} />
              </div>
              <span className="text-xs leading-tight">Tarjeta Presentación</span>
              <span className="text-[10px] text-foreground-muted font-normal mt-0.5">{isLoadingTarjeta ? "Cargando..." : "Ticket de contacto"}</span>
            </button>
          </div>
        </div>

      </div>

      {/* PANEL DERECHO: CARRITO */}
      <div className="w-full lg:w-2/3 glass-panel rounded-2xl shadow-xl flex flex-col overflow-hidden border border-[var(--surface-border)]">
        
        {/* Cabecera Carrito */}
        <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-white/5 dark:bg-black/20">
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <ShoppingCart className="text-cyan-500" />
            Carrito de Venta
          </h2>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="globalWholesale" 
                checked={globalWholesale}
                onChange={(e) => setGlobalWholesale(e.target.checked)}
                className="w-4 h-4 text-cyan-600 rounded focus:ring-cyan-500 cursor-pointer"
              />
              <label htmlFor="globalWholesale" className="text-sm font-medium text-foreground cursor-pointer">
                Aplicar Técnico a Todo
              </label>
            </div>
          </div>
        </div>

        {/* Tabla de Productos */}
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 border-b border-[var(--surface-border)] shadow-sm z-10">
              <tr>
                <th className="p-3 text-foreground-muted font-semibold text-xs">CANT</th>
                <th className="p-3 text-foreground-muted font-semibold text-xs">DESCRIPCIÓN</th>
                <th className="p-3 text-foreground-muted font-semibold text-xs">MAYORISTA</th>
                <th className="p-3 text-foreground-muted font-semibold text-xs text-right">PRECIO U.</th>
                <th className="p-3 text-foreground-muted font-semibold text-xs text-right">SUBTOTAL</th>
                <th className="p-3 text-foreground-muted font-semibold text-xs text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--surface-border)]">
              {cart.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center">
                    <ShoppingCart size={48} className="mx-auto text-[var(--surface-border)] mb-4" />
                    <p className="text-foreground-muted font-medium">El carrito está vacío</p>
                    <p className="text-sm text-[var(--surface-border)]">Escanea un código para agregar productos</p>
                  </td>
                </tr>
              ) : (
                cart.map(item => {
                  const isOrdenTaller = item.type === 'service' && item.nombre.includes('[TALLER]');
                  return (
                  <tr 
                    key={item.id_cart} 
                    onContextMenu={(e) => handleContextMenu(e, item)}
                    className={`transition-colors group cursor-context-menu ${
                      isOrdenTaller 
                        ? 'bg-orange-500/10 dark:bg-orange-500/20 hover:bg-orange-500/20 border-b-2 border-orange-500/30' 
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <td className="p-3">
                      {isOrdenTaller ? (
                        <div className="flex justify-center items-center h-8 w-14 bg-orange-500 text-white rounded-lg shadow-md font-bold text-sm">
                          1
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg w-min">
                          <button onClick={() => updateCartQty(item.id_cart, -1)} className="px-2 py-1 text-foreground-muted hover:text-red-500 transition-colors">-</button>
                          <span className="font-bold text-foreground w-6 text-center">{item.cantidad}</span>
                          <button onClick={() => updateCartQty(item.id_cart, 1)} className="px-2 py-1 text-foreground-muted hover:text-emerald-500 transition-colors">+</button>
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {isOrdenTaller ? (
                        <div>
                          <div className="flex items-center gap-2">
                            <Wrench size={16} className="text-orange-500"/>
                            <p className="font-black text-orange-700 dark:text-orange-400 text-sm">{item.nombre}</p>
                          </div>
                          <p className="text-xs font-bold text-orange-600/70 mt-0.5">{item.codigo} • Reparación de Taller</p>
                          {item.trabajo_realizado && (
                            <p className="text-[10px] text-orange-700/80 dark:text-orange-300/80 mt-1 italic font-medium leading-tight line-clamp-2 max-w-xs">
                              {item.trabajo_realizado}
                            </p>
                          )}
                          <p className="text-[9px] text-orange-500/50 mt-1 uppercase font-bold tracking-wider">Click derecho para editar trabajo</p>
                        </div>
                      ) : (
                        <div>
                          <p className="font-bold text-foreground text-sm flex items-center gap-1">
                            {item.es_insumo && <CheckCircle2 size={12} className="text-emerald-500"/>}
                            {item.nombre}
                          </p>
                          <p className="text-xs text-foreground-muted">
                            {item.codigo || 'Sin código'} • Stock: {item.es_insumo ? 'Usado' : item.stock}
                          </p>
                          {item.solicitar_identificador && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded mt-1">
                              🛡️ Requiere IMEI para garantía ({item.dias_garantia} días)
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {item.aplica_tecnico ? (
                         <div className="flex items-center">
                           <input 
                             type="checkbox" 
                             checked={item.usar_precio_tecnico}
                             onChange={() => toggleItemWholesale(item.id_cart)}
                             className="w-4 h-4 text-cyan-600 rounded focus:ring-cyan-500 cursor-pointer"
                           />
                         </div>
                      ) : (
                         <span className="text-xs text-[var(--surface-border)]">No aplica</span>
                      )}
                    </td>
                    <td className="p-3 text-right font-medium text-foreground relative">
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-foreground-muted">L.</span>
                        <input
                          type="number"
                          step="0.01"
                          value={item.precio_final}
                          onChange={(e) => updateCartPrice(item.id_cart, e.target.value)}
                          onBlur={() => validateCartPriceOnBlur(item.id_cart)}
                          className="w-20 bg-white/50 dark:bg-black/20 border border-[var(--surface-border)] rounded px-2 py-1 text-right focus:outline-none focus:border-cyan-500 font-bold"
                        />
                      </div>
                      {item.usar_precio_tecnico && <span className="block text-[10px] text-cyan-500 mt-1">Técnico</span>}
                      {item.type !== 'service' && !item.es_regalia && !item.es_insumo && Number(item.precio_final) < (item.costo || 0) && (
                        <span className="block text-[9px] text-red-500 font-bold mt-1 leading-tight">
                          Venta no puede ser menor a costo (L. {item.costo})
                        </span>
                      )}
                      
                      {item.aplica_regalia && (
                        <button 
                          onClick={() => openRegaliaModal(item.id_cart)}
                          className="mt-2 block w-full text-center bg-pink-500/10 hover:bg-pink-500/20 text-pink-600 dark:text-pink-400 text-xs py-1 rounded border border-pink-500/30 transition-colors font-bold"
                          title="Añadir artículo de regalía a este producto"
                        >
                          🎁 Añadir Regalía
                        </button>
                      )}
                    </td>
                    <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      L. {item.subtotal.toFixed(2)}
                    </td>
                    <td className="p-3 text-center flex flex-col items-center gap-1">
                      {item.type !== 'service' && !item.es_insumo && (
                        <button 
                          onClick={() => toggleRegalia(item.id_cart)} 
                          title={item.es_regalia ? "Quitar estado de Regalía" : "Marcar como Regalía (Costo 0)"}
                          className={`p-1.5 rounded-lg transition-colors ${item.es_regalia ? 'bg-pink-500 text-white' : 'text-pink-400 hover:bg-pink-500/10'}`}
                        >
                          <Tag size={16} />
                        </button>
                      )}
                      <button onClick={() => removeFromCart(item.id_cart)} className="p-1.5 text-foreground-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Checkout */}
        <div className="bg-slate-50 dark:bg-slate-900 border-t border-[var(--surface-border)] p-5">
          <div className="flex flex-col md:flex-row items-end justify-between gap-6">
            
            <div className="flex flex-wrap items-end gap-3 w-full md:w-auto">
              <div>
                 <label className="block text-sm text-foreground-muted font-medium mb-1">Método de Pago</label>
                 <select 
                   value={paymentMethod}
                   onChange={e => {
                     const nextMethod = e.target.value;
                     setPaymentMethod(nextMethod);
                     if (nextMethod !== 'Efectivo') setEfectivoRecibido("");
                     if (nextMethod !== 'Mixto') setPagosMixtos({ efectivo: "", tarjeta: "", transferencia: "" });
                   }}
                   className="w-full md:w-auto min-w-[11rem] bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-foreground font-bold focus:outline-none focus:border-cyan-500 shadow-sm"
                 >
                   <option value="Efectivo">💵 Efectivo</option>
                   <option value="Tarjeta">💳 Tarjeta</option>
                   <option value="Transferencia">🏦 Transferencia</option>
                   <option value="Credito">🧾 Al Crédito (Préstamo)</option>
                   <option value="Mixto">🔀 Mixto / Dividido</option>
                 </select>
              </div>

              {paymentMethod === 'Efectivo' && (
                <div className="flex flex-col gap-1 bg-white/70 dark:bg-black/40 p-2.5 rounded-xl border border-[var(--surface-border)] shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-xs text-foreground-muted font-bold">
                      💵 Recibido <span className="font-normal text-[11px] text-foreground-muted/80">(Opcional)</span>
                    </label>
                    {Number(efectivoRecibido) > 0 && (
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                        Cambio: L. {Math.max(0, Number(efectivoRecibido) - totals.total).toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-foreground-muted font-bold">L.</span>
                      <input 
                        type="number"
                        step="any"
                        min="0"
                        value={efectivoRecibido}
                        onChange={e => setEfectivoRecibido(e.target.value)}
                        placeholder="0.00"
                        className="w-28 bg-white dark:bg-black/60 border border-[var(--surface-border)] rounded-lg pl-7 pr-2 py-1.5 text-sm font-bold text-foreground focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setEfectivoRecibido(totals.total.toFixed(2))}
                      className="px-2 py-1.5 text-xs font-bold rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                      title="Cobro exacto"
                    >
                      Exacto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const base = Number(efectivoRecibido) || totals.total;
                        const next = Math.ceil((base + 1) / 100) * 100;
                        setEfectivoRecibido(next.toFixed(2));
                      }}
                      className="px-2 py-1.5 text-xs font-bold rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground transition-colors"
                    >
                      +100
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const base = Number(efectivoRecibido) || totals.total;
                        const next = Math.ceil((base + 1) / 500) * 500;
                        setEfectivoRecibido(next.toFixed(2));
                      }}
                      className="px-2 py-1.5 text-xs font-bold rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground transition-colors"
                    >
                      +500
                    </button>
                    {efectivoRecibido && (
                      <button
                        type="button"
                        onClick={() => setEfectivoRecibido("")}
                        className="p-1.5 text-xs text-foreground-muted hover:text-red-500 rounded-lg transition-colors"
                        title="Limpiar"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* PANEL DE PAGOS MIXTOS / DIVIDIDOS */}
              {paymentMethod === 'Mixto' && (
                <div className="flex flex-col gap-2 bg-white/80 dark:bg-black/50 p-3 rounded-2xl border border-[var(--surface-border)] shadow-md w-full md:w-auto min-w-[340px] max-w-xl animate-in fade-in">
                  <div className="flex items-center justify-between border-b border-[var(--surface-border)] pb-1.5">
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                      <span>🔀</span> Desglose de Pago Dividido
                    </span>
                    <button
                      type="button"
                      onClick={() => setPagosMixtos({ efectivo: "", tarjeta: "", transferencia: "" })}
                      className="text-[11px] text-foreground-muted hover:text-red-500 font-semibold transition-colors"
                    >
                      Limpiar
                    </button>
                  </div>

                  {/* Inputs numéricos por método */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {/* Efectivo */}
                    <div className="flex flex-col gap-1 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-[var(--surface-border)]">
                      <div className="flex justify-between items-center">
                        <label className="text-[11px] font-bold text-foreground">💵 Efectivo</label>
                        <button
                          type="button"
                          onClick={() => {
                            const rest = Math.max(0, totals.total - tarjetaMixto - transferenciaMixto);
                            setPagosMixtos(prev => ({ ...prev, efectivo: rest > 0 ? rest.toFixed(2) : "" }));
                          }}
                          className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-bold"
                          title="Cubrir restante con Efectivo"
                        >
                          Restante
                        </button>
                      </div>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-foreground-muted font-bold">L.</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={pagosMixtos.efectivo}
                          onChange={e => setPagosMixtos(prev => ({ ...prev, efectivo: e.target.value }))}
                          placeholder="0.00"
                          className="w-full bg-white dark:bg-black/60 border border-[var(--surface-border)] rounded-lg pl-7 pr-2 py-1 text-xs font-bold text-foreground focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    {/* Tarjeta */}
                    <div className="flex flex-col gap-1 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-[var(--surface-border)]">
                      <div className="flex justify-between items-center">
                        <label className="text-[11px] font-bold text-foreground">💳 Tarjeta</label>
                        <button
                          type="button"
                          onClick={() => {
                            const rest = Math.max(0, totals.total - efectivoMixto - transferenciaMixto);
                            setPagosMixtos(prev => ({ ...prev, tarjeta: rest > 0 ? rest.toFixed(2) : "" }));
                          }}
                          className="text-[10px] text-cyan-600 dark:text-cyan-400 hover:underline font-bold"
                          title="Cubrir restante con Tarjeta"
                        >
                          Restante
                        </button>
                      </div>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-foreground-muted font-bold">L.</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={pagosMixtos.tarjeta}
                          onChange={e => setPagosMixtos(prev => ({ ...prev, tarjeta: e.target.value }))}
                          placeholder="0.00"
                          className="w-full bg-white dark:bg-black/60 border border-[var(--surface-border)] rounded-lg pl-7 pr-2 py-1 text-xs font-bold text-foreground focus:outline-none focus:border-cyan-500"
                        />
                      </div>
                    </div>

                    {/* Transferencia */}
                    <div className="flex flex-col gap-1 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-[var(--surface-border)]">
                      <div className="flex justify-between items-center">
                        <label className="text-[11px] font-bold text-foreground">🏦 Transferencia</label>
                        <button
                          type="button"
                          onClick={() => {
                            const rest = Math.max(0, totals.total - efectivoMixto - tarjetaMixto);
                            setPagosMixtos(prev => ({ ...prev, transferencia: rest > 0 ? rest.toFixed(2) : "" }));
                          }}
                          className="text-[10px] text-purple-600 dark:text-purple-400 hover:underline font-bold"
                          title="Cubrir restante con Transferencia"
                        >
                          Restante
                        </button>
                      </div>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-foreground-muted font-bold">L.</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={pagosMixtos.transferencia}
                          onChange={e => setPagosMixtos(prev => ({ ...prev, transferencia: e.target.value }))}
                          placeholder="0.00"
                          className="w-full bg-white dark:bg-black/60 border border-[var(--surface-border)] rounded-lg pl-7 pr-2 py-1 text-xs font-bold text-foreground focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Resumen y validación en tiempo real */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--surface-border)] text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-foreground-muted">Ingresado: <strong className="text-foreground">L. {totalIngresadoMixto.toFixed(2)}</strong></span>
                      {restanteMixto > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-bold">
                          Restante: L. {restanteMixto.toFixed(2)}
                        </span>
                      )}
                      {cambioMixto > 0 && !isVueltoExcedidoMixto && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
                          Cambio (Efectivo): L. {cambioMixto.toFixed(2)}
                        </span>
                      )}
                      {totalIngresadoMixto === totals.total && totals.total > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 size={12} /> Pago Exacto
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Alerta si el cambio supera el efectivo recibido */}
                  {isVueltoExcedidoMixto && (
                    <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-600 dark:text-red-400 font-bold flex items-center gap-1.5">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>El vuelto (L. {cambioMixto.toFixed(2)}) supera el efectivo entregado (L. {efectivoMixto.toFixed(2)}). No se puede dar cambio de tarjeta o transferencia.</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="text-right">
              <p className="text-sm text-foreground-muted font-medium mb-1">Artículos: <span className="text-foreground">{totals.items}</span></p>
              <div className="flex items-center gap-4">
                <p className="text-4xl font-black text-emerald-600 dark:text-emerald-400">
                  L. {totals.total.toFixed(2)}
                </p>
                <button 
                  onClick={handleCheckout}
                  disabled={cart.length === 0 || isProcessing || (paymentMethod === 'Mixto' && !isMixtoCompleto)}
                  className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white px-8 py-4 rounded-xl font-bold text-lg shadow-xl shadow-emerald-500/20 transition-all flex items-center gap-2"
                >
                  {isProcessing ? 'Procesando...' : <>COBRAR <CheckCircle2 size={24} /></>}
                </button>
              </div>
            </div>

          </div>
        </div>

      </div>

      {/* MODAL SELECCION DE VARIANTE */}
      {isVariantModalOpen && variantProductSelection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-lg flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2">
                {variantSelectionMode === 'insumo' ? <Wrench className="text-amber-500"/> : <Tag className="text-purple-500"/>}
                {variantSelectionMode === 'insumo' ? 'Seleccionar Variante (Insumo Taller)' : 'Seleccionar Variante / Diseño'}
              </h2>
              <button onClick={() => { setIsVariantModalOpen(false); setVariantProductSelection(null); setVariantSelectionMode('sale'); setVariantSearchTerm(""); }} className="text-foreground-muted hover:text-foreground"><X size={20}/></button>
            </div>
            
            <div className="p-6">
              <div className="mb-4">
                <p className="text-sm text-foreground-muted font-bold">Producto Principal:</p>
                <p className="text-lg font-bold text-foreground">{variantProductSelection.nombre}</p>
                <p className="text-xs text-foreground-muted mt-1">
                  {variantSelectionMode === 'insumo'
                    ? 'Selecciona la variante que se descargará del inventario como repuesto de taller.'
                    : 'Este producto tiene múltiples variantes. Por favor selecciona la que deseas agregar al carrito.'}
                </p>
              </div>

              <div className="mb-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" size={16} />
                  <input
                    type="text"
                    value={variantSearchTerm}
                    onChange={(e) => setVariantSearchTerm(e.target.value)}
                    placeholder="Buscar variante por nombre o código de barras..."
                    autoFocus
                    className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl pl-9 pr-9 py-2.5 text-sm text-foreground focus:outline-none focus:border-purple-500"
                  />
                  {variantSearchTerm && (
                    <button
                      type="button"
                      onClick={() => setVariantSearchTerm("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
                      title="Limpiar búsqueda"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3 max-h-[50vh] overflow-y-auto custom-scrollbar pr-2">
                {/* Tarjeta del Producto Principal */}
                <div className="bg-slate-100 dark:bg-slate-800/50 border border-[var(--surface-border)] rounded-xl p-4 flex justify-between items-center transition-colors">
                  <div>
                    <p className="font-bold text-foreground text-lg">Producto Principal (Sin Variante)</p>
                    <div className="flex gap-4 mt-1">
                      <span className="text-xs text-foreground-muted">Stock: <strong className={variantProductSelection.stock > 0 ? "text-emerald-500 dark:text-emerald-400" : "text-red-500"}>{variantProductSelection.stock} unid.</strong></span>
                      <span className="text-xs text-foreground-muted">Precio: <strong className="text-blue-500 dark:text-blue-400">L. {variantProductSelection.precio_venta}</strong></span>
                    </div>
                  </div>
                  <button 
                    disabled={variantProductSelection.stock <= 0}
                    onClick={() => {
                      if (variantSelectionMode === 'insumo') {
                        addInsumoToCart(variantProductSelection, undefined, true);
                      } else {
                        addToCart(variantProductSelection, 1, true);
                        setIsVariantModalOpen(false);
                        setVariantProductSelection(null);
                        setVariantSelectionMode('sale');
                        setVariantSearchTerm("");
                      }
                    }}
                    className={`px-4 py-2 rounded-lg font-bold text-sm shadow transition-all ${variantProductSelection.stock > 0 ? 'bg-blue-600 hover:bg-blue-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted cursor-not-allowed'}`}
                  >
                    {variantProductSelection.stock > 0 ? (variantSelectionMode === 'insumo' ? 'Usar Insumo' : 'Agregar') : 'Agotado'}
                  </button>
                </div>

                {variantProductSelection.variantes && variantProductSelection.variantes.length > 0 && (
                  <div className="my-2 border-t border-[var(--surface-border)]"></div>
                )}

                {(() => {
                  const allVariants = Array.isArray(variantProductSelection.variantes)
                    ? [...variantProductSelection.variantes]
                    : [];
                  // Ordenar: variantes con stock > 0 primero y agotadas al final
                  allVariants.sort((a: any, b: any) => {
                    const aHasStock = Number(a.stock || 0) > 0 ? 1 : 0;
                    const bHasStock = Number(b.stock || 0) > 0 ? 1 : 0;
                    return bHasStock - aHasStock;
                  });
                  const query = variantSearchTerm.trim().toLowerCase();
                  const filteredVariants = query
                    ? allVariants.filter((v: any) =>
                        (v.nombre_variante && v.nombre_variante.toLowerCase().includes(query)) ||
                        (v.codigo_barras && v.codigo_barras.toLowerCase().includes(query))
                      )
                    : allVariants;

                  if (allVariants.length === 0) {
                    return <p className="text-center text-foreground-muted py-6">No se encontraron variantes configuradas para este producto.</p>;
                  }
                  if (filteredVariants.length === 0) {
                    return <p className="text-center text-foreground-muted py-6">No se encontraron variantes que coincidan con &quot;{variantSearchTerm}&quot;.</p>;
                  }

                  return filteredVariants.map((v: any) => (
                    <div key={v.id_variante} className={`bg-white dark:bg-black/20 border ${v.stock > 0 ? 'border-purple-500/30' : 'border-red-500/30 opacity-70'} rounded-xl p-4 flex justify-between items-center transition-colors`}>
                      <div>
                        <p className="font-bold text-foreground text-lg">{v.nombre_variante}</p>
                        <div className="flex flex-wrap gap-3 mt-1 items-center">
                          {v.codigo_barras && (
                            <span className="text-[11px] font-mono text-foreground-muted bg-slate-100 dark:bg-black/40 px-1.5 py-0.5 rounded">{v.codigo_barras}</span>
                          )}
                          <span className="text-xs text-foreground-muted">Stock: <strong className={v.stock > 0 ? "text-emerald-500 dark:text-emerald-400" : "text-red-500"}>{v.stock} unid.</strong></span>
                          <span className="text-xs text-foreground-muted">Precio: <strong className="text-blue-500 dark:text-blue-400">L. {v.precio_venta}</strong></span>
                        </div>
                      </div>
                      <button 
                        disabled={v.stock <= 0}
                        onClick={() => {
                          if (variantSelectionMode === 'insumo') {
                            addInsumoToCart(variantProductSelection, v);
                          } else {
                            addVariantToCart(variantProductSelection, v);
                          }
                        }}
                        className={`px-4 py-2 rounded-lg font-bold text-sm shadow transition-all ${v.stock > 0 ? (variantSelectionMode === 'insumo' ? 'bg-amber-600 hover:bg-amber-500 text-white' : 'bg-purple-600 hover:bg-purple-500 text-white') : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted cursor-not-allowed'}`}
                      >
                        {v.stock > 0 ? (variantSelectionMode === 'insumo' ? 'Usar Insumo' : 'Agregar') : 'Agotado'}
                      </button>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUSCAR MANUAL */}
      {isManualSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-4xl h-[80vh] flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><PackageSearch className="text-cyan-500"/> Búsqueda Manual de Productos</h2>
              <button onClick={() => setIsManualSearchOpen(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
            </div>
            
            <div className="p-4 border-b border-[var(--surface-border)]">
              <div className="flex gap-2 mb-4">
                <button 
                  onClick={() => setActiveSearchTab('standard')}
                  className={`flex-1 py-2 rounded-lg font-bold transition-colors ${activeSearchTab === 'standard' ? 'bg-cyan-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted hover:text-foreground'}`}
                >
                  Productos Estándar
                </button>
                <button 
                  onClick={() => setActiveSearchTab('knijico')}
                  className={`flex-1 py-2 rounded-lg font-bold transition-colors ${activeSearchTab === 'knijico' ? 'bg-orange-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted hover:text-foreground'}`}
                >
                  Pantallas Knijico
                </button>
              </div>
              <div className="flex flex-col gap-2 relative">
                {activeSearchTab === 'standard' && posCategories.length > 0 && (
                  <select 
                    value={searchCategoryFilter}
                    onChange={e => {
                      setSearchCategoryFilter(e.target.value);
                      performManualSearch(manualSearchTerm, e.target.value);
                    }}
                    className="w-full bg-white dark:bg-black/50 border-2 border-[var(--surface-border)] rounded-xl px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-cyan-500 font-bold"
                  >
                    <option value="ALL">Todas las Categorías</option>
                    {posCategories.map(cat => (
                      <option key={cat.id_categoria} value={cat.id_categoria}>{cat.nombre_categoria}</option>
                    ))}
                  </select>
                )}
                <div className="relative">
                  <Search className="absolute left-4 top-3.5 text-foreground-muted" size={20}/>
                  <input 
                    type="text" 
                    value={manualSearchTerm}
                    onChange={e => handleManualSearchInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const term = manualSearchTerm.trim().toLowerCase();
                        if (!term) return;
                        const match = manualSearchResults.find((p: any) => 
                          p.codigo?.toLowerCase() === term ||
                          (p.type === 'standard' && (term === `prd-${p.id}` || term === `prd${p.id}`)) ||
                          (p.type === 'variant' && (term === `var-${p.id_variante}` || term === `var${p.id_variante}`)) ||
                          (p.type === 'knijico' && (p.codigo?.toLowerCase() === term || p.codigo_oficial?.toLowerCase() === term))
                        );
                        if (match) {
                          addToCart(match, 1, true);
                          setIsManualSearchOpen(false);
                          scannerRef.current?.focus();
                        }
                      }
                    }}
                    placeholder="Buscar por nombre o código..."
                    className="w-full bg-white dark:bg-black/50 border-2 border-cyan-500/30 rounded-xl pl-12 pr-4 py-3 text-foreground focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {isSearchingManual ? (
                <div className="text-center p-12 text-foreground-muted">Buscando...</div>
              ) : manualSearchResults.length === 0 ? (
                <div className="text-center p-12 text-foreground-muted">No se encontraron resultados para "{manualSearchTerm}"</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {manualSearchResults.filter(i => 
                    i.type === activeSearchTab && 
                    (searchCategoryFilter === "ALL" || activeSearchTab !== 'standard' || i.categoria_id === Number(searchCategoryFilter))
                  ).length === 0 ? (
                    <div className="col-span-full text-center p-12 text-foreground-muted">No se encontraron resultados en esta categoría</div>
                  ) : (
                    manualSearchResults.filter(i => 
                      i.type === activeSearchTab && 
                      (searchCategoryFilter === "ALL" || activeSearchTab !== 'standard' || i.categoria_id === Number(searchCategoryFilter))
                    ).map(item => {
                      const isExactBarcode = Boolean(
                        manualSearchTerm.trim() && 
                        (
                          item.codigo?.toLowerCase() === manualSearchTerm.trim().toLowerCase() ||
                          (item.type === 'standard' && (manualSearchTerm.trim().toLowerCase() === `prd-${item.id}` || manualSearchTerm.trim().toLowerCase() === `prd${item.id}`))
                        )
                      );
                      return (
                      <div 
                        key={`${item.type}-${item.id}`} 
                        onDoubleClick={() => { if(item.stock >= 1 || item.es_servicio) { addToCart(item, 1, isExactBarcode); setIsManualSearchOpen(false); scannerRef.current?.focus(); } }}
                        className={`bg-white dark:bg-black/20 border rounded-xl p-4 flex justify-between items-center transition-colors cursor-pointer 
                          ${item.stock < 1 && !item.es_servicio 
                            ? 'border-red-500/30 bg-red-500/5 opacity-70 hover:border-red-500/50' 
                            : item.type === 'knijico' 
                              ? 'border-[var(--surface-border)] hover:border-orange-500/50 hover:bg-orange-500/5' 
                              : 'border-[var(--surface-border)] hover:border-cyan-500/50 hover:bg-cyan-500/5'
                          }`}
                      >
                        <div>
                          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full mb-1 inline-block ${item.type === 'knijico' ? 'bg-orange-500/20 text-orange-600' : item.es_servicio ? 'bg-amber-500/20 text-amber-600' : 'bg-cyan-500/20 text-cyan-600'}`}>
                            {item.type === 'knijico' ? 'KNIJICO' : item.es_servicio ? 'SERVICIO' : 'ESTÁNDAR'}
                          </span>
                          <p className={`font-bold text-sm ${item.stock < 1 && !item.es_servicio ? 'text-red-400' : 'text-foreground'}`}>
                            {item.nombre}
                          </p>
                          <p className="text-xs text-foreground-muted mt-1">
                            Stock: <span className={`font-bold ${item.stock < 1 && !item.es_servicio ? 'text-red-500' : 'text-foreground'}`}>{item.es_servicio ? 'Ilimitado' : item.stock}</span> • L. {item.precio_venta}
                          </p>
                        </div>
                        <div className="flex gap-2 items-center">
                          {/* Botón Descargar Insumo */}
                          {cart.some(cartItem => cartItem.type === 'service' && cartItem.nombre.includes('[TALLER]')) && (
                            <button 
                              onClick={(e) => { e.stopPropagation(); addInsumoToCart(item); }}
                              disabled={item.es_servicio || (item.stock < 1 && !(item.es_variable && item.variantes?.some((v: any) => Number(v.stock || 0) > 0)))}
                              className="bg-amber-500/10 hover:bg-amber-500 text-amber-600 hover:text-white disabled:opacity-50 px-3 py-2 rounded-lg font-bold transition-colors flex items-center justify-center"
                              title="Descargar Insumo a Costo L. 0.00"
                            >
                              <Wrench size={16} />
                            </button>
                          )}
                          
                          {/* Botón Normal de Agregar */}
                          <button 
                            onClick={(e) => { e.stopPropagation(); addToCart(item, 1, isExactBarcode); setIsManualSearchOpen(false); scannerRef.current?.focus(); }}
                            disabled={item.stock < 1 && !item.es_servicio}
                            className={`${item.stock < 1 && !item.es_servicio ? 'bg-red-500/10 text-red-500' : item.type === 'knijico' ? 'bg-orange-500/10 hover:bg-orange-500 text-orange-600' : 'bg-cyan-500/10 hover:bg-cyan-500 text-cyan-600'} hover:text-white disabled:opacity-50 px-4 py-2 rounded-lg font-bold transition-colors`}
                          >
                            {item.stock < 1 && !item.es_servicio ? 'Agotado' : '+'}
                          </button>
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL SELECCIONAR REGALÍA */}
      {isRegaliaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl h-[70vh] flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><PackageSearch className="text-pink-500"/> Seleccionar Regalía</h2>
              <button onClick={() => { setIsRegaliaModalOpen(false); setParentCartIdForRegalia(null); }} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
            </div>
            
            <div className="p-4 border-b border-[var(--surface-border)]">
              {/* Tabs de Categorías */}
              <div className="flex gap-2 mb-4 overflow-x-auto pb-2 custom-scrollbar">
                <button 
                  onClick={() => setActiveRegaliaTab('TODAS')}
                  className={`flex-shrink-0 px-4 py-2 rounded-lg font-bold transition-colors ${activeRegaliaTab === 'TODAS' ? 'bg-pink-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted hover:text-foreground'}`}
                >
                  TODAS
                </button>
                {Array.from(new Set(regaliaSearchResults.map(i => i.categoria_nombre))).filter(Boolean).map(cat => (
                  <button 
                    key={cat as string}
                    onClick={() => setActiveRegaliaTab(cat as string)}
                    className={`flex-shrink-0 px-4 py-2 rounded-lg font-bold transition-colors ${activeRegaliaTab === cat ? 'bg-pink-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-foreground-muted hover:text-foreground'}`}
                  >
                    {cat as string}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute left-4 top-3.5 text-foreground-muted" size={20}/>
                <input 
                  type="text" 
                  value={regaliaSearchTerm}
                  onChange={e => performRegaliaSearch(e.target.value)}
                  placeholder="Buscar regalía..."
                  className="w-full bg-white dark:bg-black/50 border-2 border-pink-500/30 rounded-xl pl-12 pr-4 py-3 text-foreground focus:outline-none focus:border-pink-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {isSearchingRegalias ? (
                <div className="text-center p-12 text-foreground-muted">Buscando...</div>
              ) : regaliaSearchResults.length === 0 ? (
                <div className="text-center p-12 text-foreground-muted">No se encontraron artículos de regalía. Asegúrate de haber marcado productos como "Es Regalía" en el inventario.</div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {regaliaSearchResults.filter(i => activeRegaliaTab === 'TODAS' || i.categoria_nombre === activeRegaliaTab).length === 0 ? (
                     <div className="text-center p-12 text-foreground-muted">No hay regalías en esta categoría.</div>
                  ) : (
                    regaliaSearchResults.filter(i => activeRegaliaTab === 'TODAS' || i.categoria_nombre === activeRegaliaTab).map(item => (
                      <div 
                        key={item.id} 
                        className={`bg-white dark:bg-black/20 border rounded-xl p-4 flex justify-between items-center transition-colors 
                          ${item.stock < 1 ? 'border-red-500/30 bg-red-500/5 opacity-70' : 'border-pink-500/30 hover:border-pink-500/50 hover:bg-pink-500/5'}`}
                    >
                      <div>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full mb-1 inline-block bg-pink-500/20 text-pink-600">
                          REGALÍA
                        </span>
                        <p className={`font-bold text-sm ${item.stock < 1 ? 'text-red-400' : 'text-foreground'}`}>
                          {item.nombre}
                        </p>
                        <p className="text-xs text-foreground-muted mt-1">
                          Stock: <span className={`font-bold ${item.stock < 1 ? 'text-red-500' : 'text-foreground'}`}>{item.stock}</span> • L. 0.00 (Gratis)
                        </p>
                      </div>
                      <button 
                        onClick={() => addRegaliaToCart(item)}
                        disabled={item.stock < 1}
                        className={`${item.stock < 1 ? 'bg-red-500/10 text-red-500' : 'bg-pink-500/10 hover:bg-pink-500 text-pink-600'} hover:text-white disabled:opacity-50 px-4 py-2 rounded-lg font-bold transition-colors`}
                      >
                        {item.stock < 1 ? 'Agotado' : 'Elegir'}
                      </button>
                    </div>
                  ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUSCAR CLIENTE */}
      {isClientSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl h-[70vh] flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><User className="text-emerald-500"/> Seleccionar Cliente</h2>
              <div className="flex gap-2">
                  <button 
                    type="button" 
                    onClick={() => setIsCreatingClient(true)} 
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors font-bold text-sm flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus size={16} /> Nuevo Cliente
                  </button>
                  <button type="button" onClick={() => setIsClientSearchOpen(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
                </div>
            </div>
            
            <div className="p-4 border-b border-[var(--surface-border)]">
              <div className="relative">
                <Search className="absolute left-4 top-3.5 text-foreground-muted" size={20}/>
                <input 
                  type="text" 
                  value={clientSearchTerm}
                  onChange={e => handleClientSearchInput(e.target.value)}
                  placeholder="Buscar por nombre o identidad..."
                  className="w-full bg-white dark:bg-black/50 border-2 border-emerald-500/30 rounded-xl pl-12 pr-4 py-3 text-foreground focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {isSearchingClients ? (
                <div className="text-center p-12 text-foreground-muted">Buscando clientes...</div>
              ) : clientSearchResults.length === 0 ? (
                <div className="text-center p-12 text-foreground-muted">No se encontraron clientes para "{clientSearchTerm}"</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {clientSearchResults.map(c => (
                    <button 
                      key={`${c.type}-${c.id}`} 
                      onClick={() => { 
                        setClient({ id: c.id, type: c.type, nombre: `${c.nombre} ${c.apellido || ''}`.trim(), identidad: c.identidad }); 
                        setIsClientSearchOpen(false); 
                        scannerRef.current?.focus(); 
                      }}
                      className="bg-white dark:bg-black/20 border border-[var(--surface-border)] rounded-xl p-4 flex justify-between items-center hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-colors text-left"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${c.type === 'usuario' ? 'bg-cyan-500/20 text-cyan-600' : 'bg-emerald-500/20 text-emerald-600'}`}>
                            {c.type === 'usuario' ? 'Técnico' : 'Cliente'}
                          </span>
                        </div>
                        <p className="font-bold text-foreground">{c.nombre} {c.apellido}</p>
                        <p className="text-xs text-foreground-muted mt-1">{c.numero_identidad ? `ID: ${c.numero_identidad}` : 'Consumidor Final Genérico'}</p>
                      </div>
                      <div className="text-emerald-500 font-bold">Seleccionar</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL VINCULAR ORDEN */}
      {isOrderLinkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-3xl h-[70vh] flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><Wrench className="text-orange-500"/> Vincular Orden de Taller</h2>
              <button onClick={() => setIsOrderLinkOpen(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
            </div>
            
            <div className="p-4 border-b border-[var(--surface-border)]">
              <div className="relative">
                <Search className="absolute left-4 top-3.5 text-foreground-muted" size={20}/>
                <input 
                  type="text" 
                  value={orderSearchTerm}
                  onChange={e => performOrderSearch(e.target.value)}
                  placeholder="Buscar por cliente, modelo, problema, número de orden..."
                  className="w-full bg-white dark:bg-black/50 border-2 border-orange-500/30 rounded-xl pl-12 pr-4 py-3 text-foreground focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4">
              {isSearchingOrders ? (
                 <div className="text-center p-12 text-foreground-muted">Buscando órdenes...</div>
              ) : pendingOrders.length === 0 ? (
                <div className="text-center p-12 text-foreground-muted">No se encontraron órdenes.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pendingOrders.map(o => (
                    <div key={o.id_orden} className="bg-white dark:bg-black/20 border border-[var(--surface-border)] rounded-xl p-4 flex flex-col hover:border-orange-500/50 transition-colors">
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-black text-orange-600 dark:text-orange-400">#{o.id_orden}</span>
                        <span className="bg-[var(--surface-border)] text-xs px-2 py-0.5 rounded-full">{o.estado}</span>
                      </div>
                      <p className="font-bold text-foreground text-sm">{o.cliente}</p>
                      <p className="text-sm font-medium text-foreground-muted">{o.equipo}</p>
                      <p className="text-xs text-foreground-muted mt-1 line-clamp-2">{o.problema}</p>
                      
                      <div className="mt-4 pt-3 border-t border-[var(--surface-border)] flex justify-between items-center">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">L. {o.costo}</span>
                        <button 
                          onClick={() => linkOrderToCart(o)}
                          className="bg-orange-600 hover:bg-orange-500 text-white px-4 py-1.5 rounded-lg text-sm font-bold transition-colors"
                        >
                          Vincular y Cobrar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL SERVICIO RAPIDO */}
      {isFastServiceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-md flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><Plus className="text-cyan-500"/> Servicio Rápido</h2>
              <button onClick={() => setIsFastServiceOpen(false)} className="text-foreground-muted hover:text-foreground"><X size={20}/></button>
            </div>
            
            <div className="p-6 flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground-muted mb-1">Descripción del Servicio</label>
                <input 
                  type="text"
                  autoFocus
                  value={fastServiceDesc}
                  onChange={e => setFastServiceDesc(e.target.value)}
                  placeholder="Ej: Instalación de Mica"
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground-muted mb-1">Costo (L.) <span className="text-[10px] opacity-70">(Opcional)</span></label>
                <input 
                  type="number"
                  value={fastServiceCost}
                  onChange={e => setFastServiceCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground-muted mb-1">Precio a Cobrar (L.)</label>
                <input 
                  type="number"
                  value={fastServicePrice}
                  onChange={e => setFastServicePrice(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') confirmFastService();
                  }}
                  placeholder="0.00"
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-cyan-500 font-bold"
                />
              </div>

              <button 
                onClick={confirmFastService}
                className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 rounded-xl mt-2 transition-colors"
              >
                Añadir al Carrito
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SERVICIO DE CATALOGO (dinamico) */}
      {isCatalogServiceOpen && catalogServiceProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-md flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2"><PackageSearch className="text-amber-500"/> Servicio Especial</h2>
              <button onClick={() => setIsCatalogServiceOpen(false)} className="text-foreground-muted hover:text-foreground"><X size={20}/></button>
            </div>
            
            <div className="p-6 flex flex-col gap-4">
              <div>
                <p className="text-sm text-foreground-muted font-bold mb-2">Producto Base:</p>
                <p className="text-lg text-foreground font-black">{catalogServiceProduct.nombre}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground-muted mb-1">Nota o Modelo Opcional</label>
                <input 
                  type="text"
                  autoFocus
                  value={catalogServiceDesc}
                  onChange={e => setCatalogServiceDesc(e.target.value)}
                  placeholder="Ej: iPhone 13 Pro Max..."
                  className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground-muted mb-1">Costo Real (L.)</label>
                  <input 
                    type="number"
                    value={catalogServiceCost}
                    onChange={e => setCatalogServiceCost(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-amber-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground-muted mb-1">Precio a Cobrar (L.)</label>
                  <input 
                    type="number"
                    value={catalogServicePrice}
                    onChange={e => setCatalogServicePrice(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') confirmCatalogService();
                    }}
                    placeholder="0.00"
                    className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-3 text-foreground focus:outline-none focus:border-amber-500 font-bold"
                  />
                </div>
              </div>

              <button 
                onClick={confirmCatalogService}
                className="w-full bg-amber-500 hover:bg-amber-400 text-white font-bold py-3 rounded-xl mt-2 transition-colors shadow-lg shadow-amber-500/20"
              >
                Añadir al Carrito
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ASISTENTE DE INSUMOS (TALLER) */}
      {isOrderInsumoModalOpen && currentLinkingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-2xl flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-orange-50 dark:bg-orange-950/30">
              <h2 className="text-lg font-bold flex items-center gap-2 text-orange-600 dark:text-orange-400">
                <Wrench size={24}/> Confirmación de Orden y Repuestos
              </h2>
              <button onClick={() => {
                setIsOrderInsumoModalOpen(false);
                setCurrentLinkingOrder(null);
                setInsumosList([]);
              }} className="px-4 py-2 bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-foreground rounded-lg transition-colors font-medium">Cancelar</button>
            </div>
            
            <div className="p-5">
              <div className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-xl p-4 mb-5 shadow-sm">
                <p className="text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1">Resumen de Orden #{currentLinkingOrder.id_orden}</p>
                <p className="text-base font-black text-foreground mb-1">{currentLinkingOrder.equipo}</p>
                <p className="text-sm text-foreground-muted">Costo a cobrar: <span className="font-bold text-emerald-500">L. {currentLinkingOrder.costo}</span></p>
                <p className="text-xs text-foreground-muted mt-2 border-t border-[var(--surface-border)] pt-2 line-clamp-2">Problema: {currentLinkingOrder.problema}</p>
              </div>

              <form onSubmit={handleInsumoScan} className="mb-4 relative">
                <label className="block text-sm font-bold text-foreground mb-2 flex items-center gap-2">
                  <ScanLine size={16} className="text-cyan-500"/>
                  ¿Usaste un repuesto de tienda para esta reparación?
                </label>
                <input 
                  ref={insumoScannerRef}
                  type="text" 
                  value={insumoSearchTerm}
                  onChange={e => setInsumoSearchTerm(e.target.value)}
                  placeholder="Escanea el código de barras del repuesto aquí..."
                  className="w-full bg-white dark:bg-black/50 border-2 border-cyan-500/30 rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-cyan-500"
                />
                {isInsumoSearching && <span className="absolute right-4 top-10 text-xs font-bold text-cyan-500 animate-pulse">Buscando...</span>}
              </form>

              {insumosList.length > 0 && (
                <div className="mb-4 max-h-[150px] overflow-y-auto pr-2">
                  <p className="text-xs font-bold text-foreground-muted uppercase mb-2">Repuestos Añadidos a la Orden (L. 0.00)</p>
                  <div className="flex flex-col gap-2">
                    {insumosList.map(ins => (
                      <div key={ins.id_cart} className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-500/30 rounded-lg p-2 px-3 flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 size={16} className="text-emerald-500"/>
                          <span className="text-sm font-bold text-emerald-800 dark:text-emerald-400">
                            {ins.nombre.replace('[INSUMO TALLER] ', '')}
                            {ins.cantidad > 1 ? ` (x${ins.cantidad})` : ''}
                          </span>
                        </div>
                        <button 
                          onClick={() => setInsumosList(prev => prev.filter(i => i.id_cart !== ins.id_cart))}
                          className="text-red-500 hover:text-red-700 bg-red-500/10 hover:bg-red-500/20 px-2 py-1 rounded text-xs font-bold transition-colors"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button 
                onClick={confirmOrderLink}
                className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-4 rounded-xl transition-colors shadow-lg shadow-orange-500/20 text-lg flex items-center justify-center gap-2"
              >
                Confirmar y Agregar al Carrito <ArrowRight size={20}/>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDICIÓN TRABAJO REALIZADO */}
      {isTrabajoEditModalOpen && selectedItemForEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-md flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-slate-50 dark:bg-slate-900">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Wrench className="text-cyan-500" />
                Editar Trabajo Realizado
              </h2>
            </div>
            <div className="p-5">
              <p className="text-sm text-foreground-muted mb-3 font-medium">
                Actualiza los detalles del trabajo realizado para la Orden #{selectedItemForEdit.id}. 
                Esto se guardará inmediatamente.
              </p>
              <textarea 
                value={trabajoEditText}
                onChange={e => setTrabajoEditText(e.target.value.toUpperCase())}
                placeholder="EJ. CAMBIO DE PANTALLA Y LIMPIEZA DE PIN DE CARGA..."
                className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-xl p-4 text-foreground focus:outline-none focus:border-cyan-500 min-h-[120px] resize-none"
              ></textarea>
              
              <div className="flex gap-2 mt-4">
                <button 
                  onClick={() => setIsTrabajoEditModalOpen(false)}
                  className="flex-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleSaveTrabajo}
                  disabled={isSavingTrabajo}
                  className="flex-1 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-cyan-500/20"
                >
                  {isSavingTrabajo ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AUTORIZACION VENTA */}
      {isCheckoutAuthOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden">
            <div className="p-6 flex flex-col items-center gap-3 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                <CheckCircle2 size={30} />
              </div>
              <div>
                <h2 className="text-xl font-black">PIN de Cajero</h2>
                <p className="text-xs text-foreground-muted">Ingresa tu PIN de 4 dígitos para registrar la venta</p>
              </div>

              {/* Resumen Total y Cambio */}
              <div className="w-full bg-slate-100 dark:bg-slate-800/60 rounded-xl p-3 border border-[var(--surface-border)] flex flex-col gap-1 text-left">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-foreground-muted font-medium">Total a Cobrar:</span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400 text-base">L. {totals.total.toFixed(2)}</span>
                </div>
                {paymentMethod === 'Mixto' ? (
                  <div className="mt-2 pt-2 border-t border-[var(--surface-border)] flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-foreground-muted uppercase tracking-wider">Desglose de Pago:</span>
                    {efectivoMixto > 0 && (
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-foreground-muted">💵 Efectivo:</span>
                        <span className="font-bold text-foreground">L. {efectivoMixto.toFixed(2)}</span>
                      </div>
                    )}
                    {tarjetaMixto > 0 && (
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-foreground-muted">💳 Tarjeta:</span>
                        <span className="font-bold text-foreground">L. {tarjetaMixto.toFixed(2)}</span>
                      </div>
                    )}
                    {transferenciaMixto > 0 && (
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-foreground-muted">🏦 Transferencia:</span>
                        <span className="font-bold text-foreground">L. {transferenciaMixto.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-xs font-semibold text-foreground pt-1 border-t border-dashed border-[var(--surface-border)]">
                      <span>Total Ingresado:</span>
                      <span>L. {totalIngresadoMixto.toFixed(2)}</span>
                    </div>
                    {cambioMixto > 0 && (
                      <div className="flex justify-between items-center text-xs font-black text-emerald-600 dark:text-emerald-400 pt-1">
                        <span>Cambio (Efectivo):</span>
                        <span className="text-sm">L. {cambioMixto.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                ) : paymentMethod === 'Efectivo' && Number(efectivoRecibido) > 0 ? (
                  <>
                    <div className="flex justify-between items-center text-xs text-foreground-muted">
                      <span>Efectivo Recibido:</span>
                      <span className="font-bold text-foreground">L. {Number(efectivoRecibido).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs font-bold text-emerald-600 dark:text-emerald-400 pt-1 border-t border-[var(--surface-border)]">
                      <span>Cambio a Entregar:</span>
                      <span className="font-black text-sm">L. {Math.max(0, Number(efectivoRecibido) - totals.total).toFixed(2)}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between items-center text-xs text-foreground-muted">
                    <span>Método:</span>
                    <span className="font-bold text-foreground">{paymentMethod}</span>
                  </div>
                )}
              </div>
              
              <input 
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={20}
                value={checkoutPassword}
                onChange={e => setCheckoutPassword(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') confirmCheckout();
                }}
                placeholder="PIN (4 dígitos)..."
                className="w-full bg-white dark:bg-black/50 border-2 border-emerald-500/40 rounded-xl px-4 py-3 text-center text-2xl tracking-widest font-mono font-bold text-foreground focus:outline-none focus:border-emerald-500 shadow-inner"
              />

              <div className="flex gap-2 w-full mt-2">
                <button 
                  onClick={() => setIsCheckoutAuthOpen(false)}
                  className="flex-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors text-sm"
                >
                  Cancelar
                </button>
                <button 
                  onClick={confirmCheckout}
                  disabled={isProcessing}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition-colors text-sm shadow-lg shadow-emerald-500/20"
                >
                  {isProcessing ? 'Procesando...' : 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE IMPRESION DE TICKET */}
      {/* MODAL CAPTURA DE IMEI / IDENTIFICADOR */}
      {isIMEIModalOpen && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-background border border-amber-500/30 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            
            {/* Header */}
            <div className="bg-amber-500/10 border-b border-amber-500/20 p-5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500 flex items-center justify-center text-white">
                <Shield size={20} />
              </div>
              <div>
                <h2 className="font-black text-foreground text-lg">Registrar Identificadores</h2>
                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">Ingresa el IMEI o número de serie de cada equipo</p>
                {imeiError && (
                  <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-sm p-3 rounded-xl mt-3 font-bold">
                    {imeiError}
                  </div>
                )}
              </div>
            </div>
            
            {/* Items */}
            <div className="p-5 space-y-4 max-h-[50vh] overflow-y-auto">
              {imeiItems.map(item => (
                <div key={item.id_cart} className="bg-white/5 dark:bg-black/20 rounded-xl p-4 border border-[var(--surface-border)]">
                  <div className="flex items-center gap-2 mb-3">
                    <Smartphone size={16} className="text-amber-500"/>
                    <p className="font-bold text-foreground text-sm">{item.nombre}</p>
                    <span className="text-xs text-foreground-muted ml-auto">x{item.cantidad}</span>
                  </div>
                  <input
                    type="text"
                    placeholder="IMEI / N° Serie / Código..."
                    value={imeiInputs[item.id_cart] || ''}
                    onChange={e => setImeiInputs(prev => ({ ...prev, [item.id_cart]: e.target.value }))}
                    className="w-full bg-white dark:bg-black/30 border-2 border-amber-500/30 focus:border-amber-500 rounded-lg px-4 py-2.5 text-foreground font-mono text-sm outline-none transition-colors"
                    autoFocus
                  />
                  {(item.dias_garantia || 0) > 0 && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1.5 font-medium">
                      ✓ Garantía: {item.dias_garantia} días
                    </p>
                  )}
                </div>
              ))}
            </div>
            
            {/* Botones */}
            <div className="p-5 border-t border-[var(--surface-border)] flex gap-3">
              <button
                onClick={async () => {
                    const imeisAVerificar = Object.values(imeiInputs).filter(i => i && i.trim() !== '');
                    if (imeisAVerificar.length > 0) {
                      setIsCheckingImei(true);
                      const res = await verificarDisponibilidadIMEIs(imeisAVerificar);
                      setIsCheckingImei(false);
                      if (!res.success) {
                        setImeiError(res.error || "Error al verificar");
                        return;
                      }
                    }

                    setImeiError("");
                    setIsIMEIModalOpen(false);
                    // Guardar los IMEIs en el carrito
                    setCart(prev => prev.map(item => ({
                      ...item,
                      imei: imeiInputs[item.id_cart] || item.imei || ''
                    })));
                    setCheckoutPassword("");
                    setIsCheckoutAuthOpen(true);
                  }}
                  disabled={isCheckingImei}
                  className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-black py-3 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-50"
                >
                  <CheckCircle2 size={20}/> {isCheckingImei ? 'Verificando...' : 'Continuar al Cobro'}
              </button>
              <button
                onClick={() => setIsIMEIModalOpen(false)}
                className="px-4 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {isReceiptModalOpen && receiptData && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in no-print print:hidden">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden no-print">
            <div className="p-6 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-500 mb-2">
                <Printer size={32} />
              </div>
              <h2 className="text-xl font-bold text-cyan-500">Venta Exitosa</h2>
              <p className="text-sm text-foreground-muted mb-2">¿Desea imprimir los comprobantes?</p>
              
              <div className="flex flex-col gap-2 w-full mt-4">
                <button 
                  onClick={() => handlePrint('print-root-factura')}
                  className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-cyan-500/20"
                >
                  {receiptData.type === 'entrega_taller'
                    ? 'Imprimir Comprobante de Entrega'
                    : 'Imprimir Factura'}
                </button>
                {receiptData.polizaItems && receiptData.polizaItems.length > 0 && (
                  <button 
                    onClick={() => handlePrint('print-root-poliza')}
                    className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
                  >
                    <Shield size={18} />
                    Imprimir Póliza
                  </button>
                )}
                <button 
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="w-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-3 rounded-xl transition-colors mt-2"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TARJETA DE PRESENTACIÓN */}
      {isTarjetaModalOpen && tarjetaData && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden no-print bg-white dark:bg-slate-900">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-cyan-500/10">
              <h2 className="text-base font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-2">
                <Contact size={18} /> Tarjeta de Presentación
              </h2>
              <button onClick={() => setIsTarjetaModalOpen(false)} className="text-foreground-muted hover:text-foreground">
                <X size={18} />
              </button>
            </div>

            {/* Vista previa miniatura en pantalla del ticket */}
            <div className="p-4 max-h-[60vh] overflow-y-auto bg-slate-100 dark:bg-black/30 flex justify-center custom-scrollbar">
              <div className="bg-white p-3 shadow-md rounded-lg border border-slate-200" style={{ width: '275px' }}>
                <TarjetaPresentacionReceipt {...tarjetaData} />
              </div>
            </div>

            <div className="p-4 border-t border-[var(--surface-border)] flex flex-col gap-2">
              <button 
                onClick={() => handlePrint('print-root-tarjeta')}
                className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 text-sm"
              >
                <Printer size={18} /> Imprimir Tarjeta Térmica
              </button>
              <button 
                onClick={() => setIsTarjetaModalOpen(false)}
                className="w-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-2.5 rounded-xl transition-colors text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TICKET CUENTA CREADA */}
      {isCuentaReceiptModalOpen && cuentaReceiptData && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-sm flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden no-print bg-white dark:bg-slate-900">
            <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-purple-500/10">
              <h2 className="text-base font-bold text-purple-600 dark:text-purple-400 flex items-center gap-2">
                <Mail size={18} /> Ticket de Cuenta Creada
              </h2>
              <button onClick={() => setIsCuentaReceiptModalOpen(false)} className="text-foreground-muted hover:text-foreground">
                <X size={18} />
              </button>
            </div>

            {/* Vista previa miniatura del comprobante */}
            <div className="p-4 max-h-[60vh] overflow-y-auto bg-slate-100 dark:bg-black/30 flex justify-center custom-scrollbar">
              <div className="bg-white p-3 shadow-md rounded-lg border border-slate-200" style={{ width: '275px' }}>
                <CuentaClienteReceipt {...cuentaReceiptData} />
              </div>
            </div>

            <div className="p-4 border-t border-[var(--surface-border)] flex flex-col gap-2">
              <button 
                onClick={() => handlePrint('print-root-cuenta')}
                className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-purple-500/20 flex items-center justify-center gap-2 text-sm"
              >
                <Printer size={18} /> Reimprimir Comprobante
              </button>
              <button 
                onClick={() => setIsCuentaReceiptModalOpen(false)}
                className="w-full bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-2.5 rounded-xl transition-colors text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RAÍCES OCULTAS DE IMPRESIÓN Y ESTILOS GLOBALES MEDIA PRINT */}
      <div className="print-container-wrapper" style={{ position: 'fixed', left: -9999, top: -9999, width: '72mm' }}>
        <div id="print-root-factura" className="print-ticket" style={{ display: 'none' }}>
           {receiptData && <TicketReceipt {...receiptData} />}
        </div>

        <div id="print-root-poliza" className="print-ticket" style={{ display: 'none' }}>
           {receiptData?.polizaItems && receiptData.polizaItems.length > 0 && (
             <PolizaReceipt 
               storeName={receiptData.storeName}
               propietario={receiptData.propietario}
               rtn={receiptData.rtn}
               direccion={receiptData.direccion}
               telefono={receiptData.telefono}
               fechaEmision={receiptData.fecha}
               cajero={receiptData.cajero}
               cliente={receiptData.cliente}
               items={receiptData.polizaItems}
             />
           )}
        </div>

        <div id="print-root-tarjeta" className="print-ticket" style={{ display: 'none' }}>
           {tarjetaData && <TarjetaPresentacionReceipt {...tarjetaData} />}
        </div>

        <div id="print-root-cuenta" className="print-ticket" style={{ display: 'none' }}>
           {cuentaReceiptData && <CuentaClienteReceipt {...cuentaReceiptData} />}
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @media print {
           @page {
             size: 80mm auto;
             margin: 0;
           }
           .no-print { display: none !important; }
           .print-container-wrapper {
             display: block !important;
             position: static !important;
             width: 72mm !important;
             max-width: 72mm !important;
             margin: 0 !important;
             padding: 0 !important;
             background: transparent !important;
           }
           /* Solo el contenedor activo en display: block será impreso */
           #print-root-factura[style*="display: block"], 
           #print-root-poliza[style*="display: block"],
           #print-root-tarjeta[style*="display: block"],
           #print-root-cuenta[style*="display: block"] { 
             display: block !important;
             width: 72mm !important;
             max-width: 72mm !important;
             margin: 0 !important;
             padding: 0 !important;
           }
        }
      `}} />

      {/* TOAST NOTIFICATIONS */}
      <div className="fixed bottom-4 right-4 z-[999] flex flex-col gap-2">
        {toasts.map(toast => (
          <div key={toast.id} className={`px-4 py-3 rounded-lg shadow-xl border animate-in slide-in-from-right-4 fade-in flex items-center gap-3 min-w-[300px] max-w-sm
            ${toast.type === 'error' ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400' : 
              toast.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400' :
              'bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-500/30 text-orange-600 dark:text-orange-400'
            }
          `}>
            {toast.type === 'error' && <AlertTriangle size={20} />}
            {toast.type === 'success' && <CheckCircle2 size={20} />}
            {toast.type === 'warning' && <AlertTriangle size={20} />}
            <p className="font-bold text-sm flex-1">{toast.message}</p>
            <button onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))} className="opacity-50 hover:opacity-100">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>

      {/* MODAL CREAR CLIENTE (FORMATO Y VALIDACIONES DE /clientes) */}
      <CrearClienteModal
        isOpen={isCreatingClient}
        onClose={() => setIsCreatingClient(false)}
        onSuccess={handleClientCreated}
        colorScheme="emerald"
      />

      {/* MODAL CREAR CUENTA DE CLIENTE */}
      <CrearCuentaModal
        isOpen={isCrearCuentaModalOpen}
        onClose={() => setIsCrearCuentaModalOpen(false)}
        activeStoreId={activeStoreId}
        currentClient={client}
        onSuccess={handleCuentaCreada}
        onClientSelected={(newClient) => setClient({ id: newClient.id, type: 'cliente', nombre: newClient.nombre, identidad: newClient.identidad })}
      />

    </div>
  );
}
