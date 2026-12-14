"use client";

import React, { useState, useEffect, useMemo } from "react";
import { PackageSearch, Package, Store, Plus, Minus, AlertTriangle, Filter, Search, MoreVertical, Eye, Trash2, History, Lock, ImagePlus, X, MapPin, Printer, CheckSquare, Edit2, Merge, Split, RotateCcw, RefreshCw } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { SAIRTECH_LOGO_BASE64 } from "@/lib/LogoBase64";
import { getInventario, createProducto, updateProducto, eliminarProducto, getKardexHistory, registrarMovimientoKardex, sincronizarStockConKardex, getLocalIp, getUbicaciones, crearUbicacion, editarUbicacion, eliminarUbicacion, crearProveedor, getPantallasKnijico, getLotesKnijico, createPantallaKnijico, updatePantallaKnijico, updateStockPantalla, crearLoteKnijico, editarLoteKnijico, updateCategoriaRegalia, updateCategoriaConfig, reportarDefectuoso, createCategoria, eliminarVariante, separarVarianteAProductoNormal, restaurarProducto, restaurarVariante } from "./actions";
import PantallasKnijicoTab from "./PantallasKnijicoTab";
import DefectuososTab from "./DefectuososTab";
import TrasladosTab from "./TrasladosTab";
import AuditoriaTab from "./AuditoriaTab";
import { searchGlobalStock, crearSolicitudTraslado } from "./traslados/actions";
import ProductEditForm from "./ProductEditForm";
import MergeProductsModal from "./MergeProductsModal";
import DetectDuplicatesModal from "./DetectDuplicatesModal";
import PapeleraModal from "./PapeleraModal";
import { fetchTempImages } from "../mobile-camera/actions";
import PinAuthModal from "@/components/ui/PinAuthModal";
import Sticker from "@/components/ui/Sticker";
import { printHTMLSilent, getPrintSettings, printLabelSilent } from "@/lib/PrintService";

export default function InventarioClient({ categorias, proveedores }: { categorias: any[], proveedores: any[] }) {
  const { activeStoreId, boundStoreName } = useStore();
  
  const [inventario, setInventario] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedUbicacion, setSelectedUbicacion] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [activeMainTab, setActiveMainTab] = useState<'estandar' | 'mayorista' | 'defectuosos' | 'traslados' | 'auditoria'>('estandar');

  // Global Search State
  const [isGlobalModalOpen, setIsGlobalModalOpen] = useState(false);
  const [globalProduct, setGlobalProduct] = useState<any>(null);
  const [globalStockResults, setGlobalStockResults] = useState<any[]>([]);
  const [logoFallbackState, setLogoFallbackState] = useState<string | null>(null);
  const [nombreEtiquetaState, setNombreEtiquetaState] = useState<string | null>(null);
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [solicitarQuantities, setSolicitarQuantities] = useState<{[key: string]: number}>({});
  const [solicitarLoading, setSolicitarLoading] = useState<string | null>(null);

  const getEffectiveLabelCompanyName = () => {
    if (nombreEtiquetaState) return nombreEtiquetaState;
    if (typeof window !== 'undefined') {
      const local = localStorage.getItem('label_company_name');
      if (local) return local;
    }
    return "SAIRTECH";
  };

  const handleSearchGlobal = async (producto: any) => {
    setGlobalProduct(producto);
    setIsGlobalModalOpen(true);
    setLoadingGlobal(true);
    setSolicitarQuantities({});
    const res = await searchGlobalStock(producto.id_producto);
    if (res.success) {
       const filteredResults = (res.data || []).filter((s: any) => s.tiendaId !== Number(activeStoreId));
       setGlobalStockResults(filteredResults);
    } else {
       setErrorMsg(res.error || "Error buscando disponibilidad");
       setGlobalStockResults([]);
    }
    setLoadingGlobal(false);
  };

  const handleSolicitar = async (tiendaProveeId: number, maxStock: number, idVariante?: number) => {
    const key = idVariante ? `${tiendaProveeId}-v-${idVariante}` : `${tiendaProveeId}`;
    const qty = solicitarQuantities[key] || 1;
    if (qty <= 0 || qty > maxStock) {
      alert("Cantidad inválida para solicitar.");
      return;
    }

    setSolicitarLoading(key);
    const res = await crearSolicitudTraslado(
      Number(activeStoreId),
      tiendaProveeId,
      currentUserId || 0, 
      qty,
      globalProduct.id_producto,
      undefined,
      idVariante
    );
    setSolicitarLoading(null);

    if (res.success) {
      alert("¡Solicitud enviada exitosamente! La otra sucursal la verá en su pestaña de Traslados.");
      setIsGlobalModalOpen(false);
    } else {
      alert(res.error || "Hubo un error al crear la solicitud.");
    }
  };

  // PinAuth State
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        const uid = Number(d?.user?.userId || d?.user?.id_usuario || d?.user?.id || 0);
        if (uid > 0) {
          setCurrentUserId(uid);
        }
      })
      .catch(() => {});
  }, []);

  // Knijico State
  const [pantallasList, setPantallasList] = useState<any[]>([]);
  const [lotesKnijico, setLotesKnijico] = useState<any[]>([]);
  const [loadingKnijico, setLoadingKnijico] = useState(false);
  const [isKnijicoModalOpen, setIsKnijicoModalOpen] = useState(false);
  const [isLotesModalOpen, setIsLotesModalOpen] = useState(false);
  const [selectedPantalla, setSelectedPantalla] = useState<any>(null);
  const [selectedLote, setSelectedLote] = useState(""); // Filter
  
  const [proveedoresList, setProveedoresList] = useState(proveedores || []);
  const [ubicacionesList, setUbicacionesList] = useState<any[]>([]);

  // Modals para Ubicaciones y Proveedores
  const [isProvModalOpen, setIsProvModalOpen] = useState(false);
  const [newProvName, setNewProvName] = useState("");
  
  const [isUbModalOpen, setIsUbModalOpen] = useState(false);
  const [ubFormName, setUbFormName] = useState("");
  const [ubEditId, setUbEditId] = useState<number | null>(null);
  
  const [isReasignModalOpen, setIsReasignModalOpen] = useState(false);
  const [ubToDelete, setUbToDelete] = useState<number | null>(null);
  const [ubToReasign, setUbToReasign] = useState<string>("");

  // Label Printing
  const [labelProduct, setLabelProduct] = useState<any>(null);

  const handlePrintLabel = async (producto: any) => {
    const settings = getPrintSettings();
    if (!settings.stickerPrinter) {
      alert("No has configurado una impresora de etiquetas en Configuración.");
      return;
    }
    
    const copiesStr = window.prompt("¿Cuántas copias desea imprimir?", "1");
    if (copiesStr === null) return; // Canceló
    const copies = parseInt(copiesStr, 10);
    if (isNaN(copies) || copies <= 0) return;
    
    const isVariant = !!producto.id_variante;
    // Mostrar ÚNICAMENTE el nombre de la variante (sin corchetes ni anteponer el padre)
    const desc = isVariant 
      ? (producto.nombre_variante || producto.nombre) 
      : (producto.nombre || producto.nombre_producto);
    const barcode = producto.codigo_barras || (isVariant ? `VAR${producto.id_variante}` : `PRD${producto.id_producto}`);
    const loc = producto.Ubicacion?.nombre_ubicacion || producto.Ubicacion?.nombre || producto.ubicacion || "";

    const effectiveStore = getEffectiveLabelCompanyName();
    const props = {
      type: 'estandar' as const,
      description: desc,
      barcodeValue: barcode,
      location: loc,
      storeName: effectiveStore,
      logoBase64: logoFallbackState || SAIRTECH_LOGO_BASE64
    };

    const success = await printLabelSilent(settings.stickerPrinter, props, copies);
    if (success) {
      alert(`Se enviaron ${copies} etiqueta(s) de "${desc}" a la impresora.`);
    } else {
      alert("Hubo un problema al imprimir la etiqueta.");
    }
  };

  // Categorias Modal State
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [categoriasList, setCategoriasList] = useState(categorias || []);

  // Create Product Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  

  // Action Menu State
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null);

  // Modal Unificacion (Merge)
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergeProduct, setMergeProduct] = useState<any>(null);
  
  // Detección Automática de Duplicados
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState(false);

  // Papelera de Eliminados
  const [isPapeleraOpen, setIsPapeleraOpen] = useState(false);

  // Expanded Rows for Variants
  const [expandedRows, setExpandedRows] = useState<number[]>([]);
  const toggleRow = (id: number) => {
    setExpandedRows(prev => {
      const isExpanded = prev.includes(id);
      if (isExpanded) {
        return prev.filter(r => r !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  // Edit/Kardex Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'detalles' | 'kardex'>('detalles');

  // Kardex State
  const [kardexHistory, setKardexHistory] = useState<any[]>([]);
  const [loadingKardex, setLoadingKardex] = useState(false);
  const [showNewMovement, setShowNewMovement] = useState(false);
  const [kardexFilter, setKardexFilter] = useState<string>('all');
  const [movTargetVariant, setMovTargetVariant] = useState<string>('base');
  
  // Movement Form
  const [movData, setMovData] = useState({
    tipo: 'Entrada' as 'Entrada' | 'Salida',
    cantidad: 1,
    descripcion: 'Ajuste Manual del Kardex',
    password: ''
  });
  const [savingMov, setSavingMov] = useState(false);
  const [movError, setMovError] = useState('');
  const [syncingStockId, setSyncingStockId] = useState<number | string | null>(null);

  const handleSincronizarStock = async (idProducto: number, idVariante?: number) => {
    if (!activeStoreId) return;
    const syncKey = idVariante ? `${idProducto}-${idVariante}` : idProducto;
    setSyncingStockId(syncKey);
    try {
      const res = await sincronizarStockConKardex(idProducto, activeStoreId, idVariante);
      if (res.success) {
        alert(res.mensaje || "Stock sincronizado con éxito.");
        await loadData();
        if (selectedProduct && selectedProduct.id_producto === idProducto) {
          await loadKardex();
        }
      } else {
        alert(res.error || "No se pudo sincronizar el stock.");
      }
    } catch (e: any) {
      alert("Error al sincronizar: " + (e?.message || String(e)));
    } finally {
      setSyncingStockId(null);
    }
  };

  // Defectuosos Modal State
  const [isDefectuosoModalOpen, setIsDefectuosoModalOpen] = useState(false);
  const [defProducto, setDefProducto] = useState<any>(null);
  const [defData, setDefData] = useState({
    cantidad: 1,
    motivo: '',
    estado: 'Pendiente',
    password: ''
  });
  const [savingDef, setSavingDef] = useState(false);
  const [defError, setDefError] = useState('');

  // Form State for new product
  const [formData, setFormData] = useState({
    codigo_barras: "",
    nombre_producto: "",
    id_categoria: "",
    precio_compra: "",
    precio_venta: "",
    aplica_precio_tecnico: false,
    precio_tecnico: "",
    id_proveedor: "",
    id_ubicacion: "",
    stock_inicial: "0",
    stock_minimo: "5",
    es_regalia: false,
    es_variable: false,
    variantes: [] as Array<{
      codigo_barras?: string;
      nombre_variante: string;
      precio_compra?: string;
      precio_venta: string;
      precio_tecnico?: string;
      stock_inicial: string;
    }>
  });

  // Duplicate Prevention State
  const [similarProducts, setSimilarProducts] = useState<any[]>([]);
  const [ignoredDuplicateName, setIgnoredDuplicateName] = useState("");

  useEffect(() => {
    if (isModalOpen && formData.nombre_producto.length > 4) {
      const timeoutId = setTimeout(() => {
        const searchWords = formData.nombre_producto.toLowerCase().trim().split(' ').filter(w => w.length > 2);
        
        if (searchWords.length > 0) {
          // Buscamos TODOS los productos que contengan TODAS las palabras clave
          const found = inventario.filter(i => {
            const pName = (i.nombre || '').toLowerCase();
            return searchWords.every(word => pName.includes(word));
          });
          
          setSimilarProducts(found.slice(0, 4)); // Mostrar máximo 4 resultados
        } else {
          setSimilarProducts([]);
        }
      }, 500); // Debounce de 500ms
      
      return () => clearTimeout(timeoutId);
    } else {
      setSimilarProducts([]);
    }
  }, [formData.nombre_producto, inventario, isModalOpen]);

  // Image Upload State
  const [images, setImages] = useState<string[]>([]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      if (images.length + filesArray.length > 4) {
        setErrorMsg("Máximo 4 fotografías por producto.");
        return;
      }
      
      filesArray.forEach(file => {
        const reader = new FileReader();
        reader.onloadend = () => {
          setImages(prev => {
            if (prev.length < 4) return [...prev, reader.result as string];
            return prev;
          });
        };
        reader.readAsDataURL(file);
      });
    }
  };

  const removeImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  // Mobile Sync State
  const [sessionId, setSessionId] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const [syncMessage, setSyncMessage] = useState("");

  useEffect(() => {
    async function setupQr() {
      if (isModalOpen) {
        const newSession = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
        setSessionId(newSession);
        
        // Fetch the real local IP from the server
        const ip = await getLocalIp();
        const port = window.location.port || '80';
        const timestamp = new Date().getTime();
        setQrUrl(`http://${ip}:${port}/mobile-camera?session=${newSession}&t=${timestamp}`);
      } else {
        setSessionId("");
        setQrUrl("");
      }
    }
    setupQr();
  }, [isModalOpen]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isModalOpen && sessionId) {
      interval = setInterval(async () => {
        const res = await fetchTempImages(sessionId);
        if (res.success && res.data && res.data.length > 0) {
          setSyncMessage(`¡Se recibió 1 nueva foto desde el teléfono!`);
          setTimeout(() => setSyncMessage(""), 4000);
          setImages(prev => {
            const nuevas = [...prev];
            res.data.forEach((img: string) => {
              if (nuevas.length < 4) nuevas.push(img);
            });
            return nuevas;
          });
        }
      }, 2000);
    }
    return () => clearInterval(interval);
  }, [isModalOpen, sessionId]);


  const [debouncedPrices, setDebouncedPrices] = useState({ compra: "", venta: "", tecnico: "" });
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPrices({
        compra: formData.precio_compra,
        venta: formData.precio_venta,
        tecnico: formData.precio_tecnico
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [formData.precio_compra, formData.precio_venta, formData.precio_tecnico]);
  
  const showVentaError = debouncedPrices.venta.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.venta);
  const showTecnicoError = formData.aplica_precio_tecnico && debouncedPrices.tecnico.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.tecnico);

  
  const handleDeleteProducto = async (id: number) => {
    if (confirm("¿Estás seguro de que deseas eliminar este producto de esta sucursal?")) {
      const res = await eliminarProducto(id, activeStoreId!);
      if (res.success) {
        setInventario(inventario.filter(i => i.id_producto !== id));
        setActiveMenuId(null);
      } else {
        alert(res.error);
      }
    }
  };

  const handleSepararVariante = async (variante: any) => {
    const ok = window.confirm(`¿Deseas retirar la variante "${variante.nombre_variante}" y convertirla en un producto normal independiente?\n\nSu stock (${variante.stock || 0} uds) y código de barras serán transferidos.`);
    if (!ok) return;

    setLoading(true);
    const res = await separarVarianteAProductoNormal(variante.id_variante, Number(activeStoreId));
    if (res.success) {
      alert(`¡Variante convertida con éxito en producto normal independiente!\nNombre: "${res.nuevoNombre}"`);
      await loadData();
    } else {
      alert(res.error || "Ocurrió un error al separar la variante.");
      setLoading(false);
    }
  };

  const handleEliminarVariante = async (variante: any) => {
    const stockInfo = Number(variante.stock || 0) > 0 ? `\n\nTiene ${variante.stock} unidades en stock que se darán de baja en el Kardex.` : '';
    const ok = window.confirm(`¿Estás seguro de eliminar permanentemente la variante "${variante.nombre_variante}"?${stockInfo}`);
    if (!ok) return;

    setLoading(true);
    const res = await eliminarVariante(variante.id_variante, Number(activeStoreId));
    if (res.success) {
      alert(`Variante "${variante.nombre_variante}" eliminada con éxito.`);
      await loadData();
    } else {
      alert(res.error || "Ocurrió un error al eliminar la variante.");
      setLoading(false);
    }
  };

  const loadData = async () => {
    if (!activeStoreId) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await getInventario(activeStoreId);
      if (res.success) {
        setInventario(res.data!);
        setLogoFallbackState(res.logoFallback || null);
        if (res.nombreEtiqueta) setNombreEtiquetaState(res.nombreEtiqueta);
        if (res.data) {
          setSelectedProduct((prev: any) => {
            if (!prev) return null;
            const fresh = res.data!.find((p: any) => p.id_producto === prev.id_producto);
            return fresh ? { ...prev, ...fresh } : prev;
          });
        }
      } else {
        setErrorMsg(res.error || "Error desconocido");
      }
    } catch (e: any) {
      setErrorMsg("Error de red o servidor: " + e.message);
    }
    setLoading(false);
  };

  const fetchUbicacionesData = async () => {
    if (!activeStoreId) return;
    const res = await getUbicaciones(activeStoreId);
    if (res.success) {
      setUbicacionesList(res.data!);
    }
  };

  const loadKnijicoData = async () => {
    if (!activeStoreId) return;
    setLoadingKnijico(true);
    const [pRes, lRes] = await Promise.all([
      getPantallasKnijico(activeStoreId),
      getLotesKnijico(activeStoreId)
    ]);
    if (pRes.success) {
      setPantallasList(pRes.data!);
      if (pRes.nombreEtiqueta) setNombreEtiquetaState(pRes.nombreEtiqueta);
      if (pRes.logoFallback && !logoFallbackState) setLogoFallbackState(pRes.logoFallback);
    }
    if (lRes.success) setLotesKnijico(lRes.data!);
    setLoadingKnijico(false);
  };

  useEffect(() => {
    loadData();
    fetchUbicacionesData();
    loadKnijicoData();
    
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStoreId]);

  const handleSaveProduct = async () => {
    if (!formData.nombre_producto || !formData.id_categoria || !formData.precio_venta) {
      setErrorMsg("Nombre, categoría y precio de venta son obligatorios.");
      return;
    }
    
    if (Number(formData.precio_compra) > Number(formData.precio_venta)) {
      setErrorMsg("El precio de venta no puede ser menor al precio de compra.");
      return;
    }
    if (formData.aplica_precio_tecnico && Number(formData.precio_compra) > Number(formData.precio_tecnico)) {
      setErrorMsg("El precio mayorista no puede ser menor al precio de compra.");
      return;
    }
    
    setSaving(true);
    setErrorMsg("");
    
    const payload = {
      ...formData,
      id_usuario: currentUserId || undefined,
      imagen_1: images[0] || null,
      imagen_2: images[1] || null,
      imagen_3: images[2] || null,
      imagen_4: images[3] || null,
    };
    
    const res = await createProducto(payload, activeStoreId!);
    if (res.success) {
      setIsModalOpen(false);
      setImages([]);
      setFormData({
        codigo_barras: "", nombre_producto: "", id_categoria: "", precio_compra: "", 
        precio_venta: "", aplica_precio_tecnico: false, precio_tecnico: "", id_proveedor: "", id_ubicacion: "", 
        stock_inicial: "0", stock_minimo: "5", es_regalia: false, es_variable: false, variantes: []
      });
      loadData();
    } else {
      setErrorMsg(res.error!);
    }
    setSaving(false);
  };

  const openEditModal = async (product: any) => {
    setSelectedProduct(product);
    setActiveMenuId(null);
    setActiveTab('detalles');
    setShowNewMovement(false);
    setIsEditModalOpen(true);
  };

  const openDefectuosoModal = (product: any) => {
    setDefProducto(product);
    setDefData({ cantidad: 1, motivo: '', estado: 'Pendiente', password: '' });
    setDefError('');
    setActiveMenuId(null);
    setIsDefectuosoModalOpen(true);
  };

  const loadKardex = async () => {
    if (!selectedProduct || !activeStoreId) return;
    setLoadingKardex(true);
    const res = await getKardexHistory(selectedProduct.id_producto, activeStoreId);
    if (res.success) {
      setKardexHistory(res.data!);
    }
    setLoadingKardex(false);
  };

  useEffect(() => {
    if (isEditModalOpen && activeTab === 'kardex') {
      loadKardex();
    }
  }, [activeTab, isEditModalOpen]);

  const handleSaveMovement = async () => {
    setMovError("");
    if (movData.cantidad <= 0) {
      setMovError("La cantidad debe ser mayor a 0");
      return;
    }
    if (!movData.password) {
      setMovError("Se requiere contraseña para firmar el movimiento");
      return;
    }

    setSavingMov(true);
    const idVariante = selectedProduct.es_variable
      ? (movTargetVariant === 'base' ? undefined : Number(movTargetVariant))
      : (selectedProduct.isVariant ? selectedProduct.id_variante : undefined);

    const res = await registrarMovimientoKardex(
      selectedProduct.id_producto,
      activeStoreId!,
      movData.tipo,
      movData.cantidad,
      movData.descripcion,
      movData.password,
      idVariante
    );

    if (res.success) {
      setShowNewMovement(false);
      setMovData({ ...movData, cantidad: 1, password: '' });
      await loadKardex();
      await loadData(); // Reload main inventory table to reflect new stock

      // Forzar actualización inmediata del estado local para reflejar el stock correcto en el encabezado
      if (res.nuevoStock !== undefined) {
        setSelectedProduct((prev: any) => {
          if (!prev) return null;
          if (idVariante) {
            const updatedVars = prev.variantes?.map((v: any) => 
              v.id_variante === idVariante ? { ...v, stock: res.nuevoStock } : v
            );
            return {
              ...prev,
              variantes: updatedVars,
              stock: (prev.stock_padre || 0) + (updatedVars?.reduce((s: number, v: any) => s + (v.stock || 0), 0) || 0)
            };
          } else {
            return {
              ...prev,
              stock: res.nuevoStock,
              stock_padre: res.nuevoStock
            };
          }
        });
      }
    } else {
      setMovError(res.error!);
    }
    setSavingMov(false);
  };

  const handleCrearProveedor = async () => {
    if (!newProvName.trim()) return;
    const res = await crearProveedor(newProvName.trim());
    if (res.success) {
      setProveedoresList([...proveedoresList, res.data!]);
      setFormData({ ...formData, id_proveedor: res.data!.id_proveedor.toString() });
      setIsProvModalOpen(false);
      setNewProvName("");
    } else {
      alert(res.error);
    }
  };

  const handleCrearUbicacion = async () => {
    if (!ubFormName.trim() || !activeStoreId) return;
    const res = await crearUbicacion(activeStoreId, ubFormName.trim());
    if (res.success) {
      setUbicacionesList([...ubicacionesList, res.data!]);
      setFormData({ ...formData, id_ubicacion: res.data!.id_ubicacion.toString() });
      setIsUbModalOpen(false);
      setUbFormName("");
    } else {
      alert(res.error);
    }
  };

  const handleEditarUbicacion = async () => {
    if (!ubFormName.trim() || !ubEditId) return;
    const res = await editarUbicacion(ubEditId, ubFormName.trim());
    if (res.success) {
      setUbicacionesList(ubicacionesList.map(u => u.id_ubicacion === ubEditId ? res.data! : u));
      setIsUbModalOpen(false);
      setUbFormName("");
      setUbEditId(null);
    } else {
      alert(res.error);
    }
  };

  const handleIntentarEliminarUbicacion = (id: number) => {
    // Verificar si hay productos en el estado local que usen esta ubicación
    const enUso = inventario.some(i => i.ubicacion === ubicacionesList.find(u => u.id_ubicacion === id)?.nombre_ubicacion);
    if (enUso) {
      setUbToDelete(id);
      setIsReasignModalOpen(true);
    } else {
      ejecutarEliminacionUbicacion(id, 0); // 0 o null si no se necesita reasignar
    }
  };

  const ejecutarEliminacionUbicacion = async (id: number, idReasignacion: number) => {
    const res = await eliminarUbicacion(id, idReasignacion);
    if (res.success) {
      setUbicacionesList(ubicacionesList.filter(u => u.id_ubicacion !== id));
      setIsReasignModalOpen(false);
      setUbToDelete(null);
      setUbToReasign("");
      loadData(); // recargar para ver la nueva asignación
    } else {
      alert(res.error);
    }
  };

  const filteredInventario = useMemo(() => {
    return inventario.filter(i => {
      // Filtro de eliminados
      if (!showDeleted && i.eliminado) return false;
      if (showDeleted && !i.eliminado) return false;

      // Filtro de categoría
      const matchesCategory = selectedCategory === "" || i.categoria.toLowerCase().includes(selectedCategory.toLowerCase());
      if (!matchesCategory) return false;

      // Filtro de ubicación
      if (selectedUbicacion.trim() !== "") {
        const selUb = selectedUbicacion.trim().toLowerCase();
        const itemUb = (i.ubicacion || "").toLowerCase();
        if (selUb === "sin ubicación" || selUb === "sin ubicacion") {
          const isSinUb = !i.ubicacion || itemUb === "sin ubicación" || itemUb === "sin ubicacion" || itemUb === "";
          if (!isSinUb) return false;
        } else if (!itemUb.includes(selUb)) {
          return false;
        }
      }

      // Búsqueda de texto (cada palabra)
      const searchWords = searchTerm.trim().toLowerCase().split(' ').filter(w => w.length > 0);
      const matchesSearch = searchWords.length === 0 || searchWords.every(word => {
        const wordClean = word.replace(/^0+/, '');
        const idMatch = word.match(/^prd[-']?(\d+)$/i);
        const idNum = idMatch ? parseInt(idMatch[1], 10) : undefined;
        const varMatch = word.match(/^var[-']?(\d+)$/i);
        const varIdNum = varMatch ? parseInt(varMatch[1], 10) : undefined;

        // 1. Coincidencia a nivel de producto padre
        const parentMatches = (
          i.nombre.toLowerCase().includes(word) ||
          (i.codigo_barras && i.codigo_barras.toLowerCase().includes(word)) ||
          (i.codigo_barras && wordClean && i.codigo_barras.replace(/^0+/, '').includes(wordClean)) ||
          (idNum !== undefined && i.id_producto === idNum)
        );

        if (parentMatches) return true;

        // 2. Coincidencia a nivel de variantes hijas
        if (i.es_variable && i.variantes && i.variantes.length > 0) {
          return i.variantes.some((v: any) => {
            const vCode = (v.codigo_barras || `VAR${v.id_variante}`).toLowerCase();
            const vCodeClean = vCode.replace(/^0+/, '');
            const vName = (v.nombre_variante || '').toLowerCase();

            return (
              vName.includes(word) ||
              vCode.includes(word) ||
              (wordClean && vCodeClean.includes(wordClean)) ||
              (varIdNum !== undefined && v.id_variante === varIdNum) ||
              (wordClean && String(v.id_variante) === wordClean)
            );
          });
        }

        return false;
      });
      
      return matchesSearch;
    });
  }, [inventario, showDeleted, selectedCategory, selectedUbicacion, searchTerm]);

  // Auto-expandir filas de productos variables cuando el término de búsqueda coincida con una variante
  useEffect(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return;

    const termClean = term.replace(/^0+/, '');
    const varMatch = term.match(/^var[-']?(\d+)$/i);
    const varIdNum = varMatch ? parseInt(varMatch[1], 10) : undefined;

    const matchingParentIds: number[] = [];

    filteredInventario.forEach(item => {
      if (item.es_variable && item.variantes && item.variantes.length > 0) {
        const matchesVariant = item.variantes.some((v: any) => {
          const vCode = (v.codigo_barras || `VAR${v.id_variante}`).toLowerCase();
          const vCodeClean = vCode.replace(/^0+/, '');
          const vName = (v.nombre_variante || '').toLowerCase();

          return (
            vCode === term ||
            (termClean && vCodeClean === termClean) ||
            vCode.includes(term) ||
            vName.includes(term) ||
            (varIdNum !== undefined && v.id_variante === varIdNum) ||
            (termClean && String(v.id_variante) === termClean)
          );
        });

        if (matchesVariant) {
          matchingParentIds.push(item.id_producto);
        }
      }
    });

    if (matchingParentIds.length > 0) {
      setExpandedRows(prev => {
        const set = new Set([...prev, ...matchingParentIds]);
        return Array.from(set);
      });
    }
  }, [searchTerm, filteredInventario]);

  if (!activeStoreId) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] animate-in fade-in zoom-in duration-500">
        <div className="w-24 h-24 bg-primary/20 rounded-full flex items-center justify-center mb-6 border border-primary/30">
          <Store size={48} className="text-primary" />
        </div>
        <h2 className="text-3xl font-bold text-foreground mb-3">Ninguna Tienda Seleccionada</h2>
        <p className="text-foreground-muted max-w-md text-center">Selecciona una sucursal en el menú de la parte superior derecha.</p>
      </div>
    );
  }

  
  const renderedTable = useMemo(() => (<>
    
    <div className="md:hidden flex flex-col gap-4 p-4">
      {filteredInventario.length === 0 ? (
        <div className="text-center p-8 text-foreground-muted bg-white dark:bg-black/20 rounded-xl border border-[var(--surface-border)]">No hay resultados</div>
      ) : (
        filteredInventario.map(item => (
          <React.Fragment key={item.id_producto}>
            <div className="bg-white dark:bg-black/20 border border-[var(--surface-border)] rounded-2xl p-4 shadow-sm flex flex-col gap-3 relative">
              
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden border border-[var(--surface-border)] shrink-0 flex items-center justify-center relative">
                  {item.ruta_img1 || logoFallbackState ? (
                    <img src={item.ruta_img1 || logoFallbackState} alt="Prod" className="w-full h-full object-cover" />
                  ) : (
                    <Package size={24} className="text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-blue-500">{item.categoria || item.Categoria?.nombre || 'S/C'}</span>
                    <span className="text-[10px] text-foreground-muted flex items-center gap-1 font-mono">
                      <MapPin size={10} className="text-amber-500 shrink-0" />
                      {item.ubicacion || 'Sin Ubicación'}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-foreground leading-tight flex items-center gap-2">
                    <span className="truncate">{item.nombre}</span>
                    {item.es_variable && (
                      <button
                        type="button"
                        onClick={() => toggleRow(item.id_producto)}
                        className={`flex items-center justify-center p-1.5 rounded-md transition-colors shrink-0 ${
                          expandedRows.includes(item.id_producto)
                            ? 'bg-purple-500 text-white shadow-md shadow-purple-500/20' 
                            : 'bg-purple-500/10 text-purple-500 hover:bg-purple-500/20'
                        }`}
                        title="Ver variantes"
                      >
                        <Merge size={14} className={`transition-transform duration-300 ${expandedRows.includes(item.id_producto) ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                  <div className="text-[10px] text-foreground-muted font-mono mt-1">{item.codigo_barras || '-'}</div>
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-1 mt-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl text-center">
                <div>
                  <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider">P. Venta</p>
                  <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">L. {Number(item.precio_venta).toFixed(2)}</p>
                </div>
                {item.aplica_precio_tecnico ? (
                  <div>
                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider">P. Técnico</p>
                    <p className="text-sm font-black text-orange-500">L. {Number(item.precio_tecnico).toFixed(2)}</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider">P. Técnico</p>
                    <p className="text-sm font-black text-foreground-muted">-</p>
                  </div>
                )}
                <div>
                  <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider">Stock</p>
                  <p className={`text-sm font-black ${item.stock > item.stock_minimo ? 'text-blue-500' : 'text-red-500'}`}>
                    {item.stock}
                  </p>
                </div>
              </div>

              {/* Acciones Móviles */}
              <div className="flex gap-2 mt-2">
                <button 
                  onClick={() => openEditModal(item)}
                  className="flex-1 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex justify-center items-center gap-1 shadow-lg shadow-blue-500/20 active:scale-95 transition-transform"
                >
                  <Edit2 size={16} /> Detalles
                </button>
                <button 
                  onClick={() => openDefectuosoModal(item)}
                  className="w-12 h-12 bg-orange-100 hover:bg-orange-200 dark:bg-orange-500/20 dark:hover:bg-orange-500/30 text-orange-600 dark:text-orange-400 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                >
                  <AlertTriangle size={16} />
                </button>
              </div>

              {/* Variantes Expandidas en Móvil */}
              {item.es_variable && expandedRows.includes(item.id_producto) && (
                <div className="bg-purple-500/5 border-l-4 border-l-purple-500 rounded-r-2xl p-4 -mt-2 shadow-sm mb-2">
                  <h4 className="text-sm font-bold text-purple-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Merge size={16} /> Variantes
                  </h4>
                  <div className="grid gap-3">
                    {item.variantes && item.variantes.length > 0 ? (
                      <>
                        {(item.stock_padre || 0) > 0 && (
                          <div className="flex flex-col gap-2 bg-amber-500/10 border border-amber-500/30 p-3 rounded-lg shadow-sm mb-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-sm text-amber-700 dark:text-amber-300">{item.nombre} <span className="text-[10px] uppercase opacity-70 font-bold">(Stock Base Sin Asignar)</span></span>
                              <span className="font-mono text-[10px] bg-amber-500/20 px-1.5 py-0.5 rounded text-amber-800 dark:text-amber-200">{item.codigo_barras || 'Sin código'}</span>
                            </div>
                            <div className="flex items-center justify-between mt-1">
                              <div className="flex flex-col">
                                <span className="text-[10px] text-amber-700/70 dark:text-amber-300/70 uppercase font-bold">Venta</span>
                                <span className="text-amber-600 dark:text-amber-400 font-bold text-sm">L. {Number(item.precio_venta).toFixed(2)}</span>
                              </div>
                              <div className="px-2 py-1 rounded-full font-bold text-[10px] bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                {item.stock_padre} uds.
                              </div>
                            </div>
                            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-amber-500/20">
                              <button 
                                onClick={() => {
                                  setSelectedProduct({ ...item, isVariant: false });
                                  setKardexFilter('base');
                                  setMovTargetVariant('base');
                                  setActiveTab('kardex');
                                  setShowNewMovement(false);
                                  setIsEditModalOpen(true);
                                }}
                                className="flex-1 py-1.5 text-[10px] font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-md flex items-center justify-center gap-1"
                              >
                                <History size={12} /> Kardex
                              </button>
                              <button 
                                onClick={() => handlePrintLabel(item)}
                                className="flex-1 py-1.5 text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-200 rounded-md flex items-center justify-center gap-1"
                              >
                                <Printer size={12} /> Etiqueta
                              </button>
                              <button 
                                onClick={() => openDefectuosoModal(item)}
                                className="flex-1 py-1.5 text-[10px] font-bold bg-orange-500/20 text-orange-600 dark:text-orange-400 rounded-md flex items-center justify-center gap-1"
                              >
                                <AlertTriangle size={12} /> Falla
                              </button>
                            </div>
                          </div>
                        )}
                        {item.variantes.map((v: any) => {
                        const stockVariante = v.stock || 0;
                        return (
                          <div key={v.id_variante} className="flex flex-col gap-2 bg-background border border-[var(--surface-border)] p-3 rounded-lg shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-sm">{v.nombre_variante}</span>
                              <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">{v.codigo_barras || 'Sin código'}</span>
                            </div>
                            <div className="flex items-center justify-between mt-1">
                              <div className="flex flex-col">
                                <span className="text-[10px] text-muted-foreground uppercase font-bold">Venta</span>
                                <span className="text-emerald-400 font-bold text-sm">L. {Number(v.precio_venta).toFixed(2)}</span>
                              </div>
                              <div className={`px-2 py-1 rounded-full font-bold text-[10px] ${
                                stockVariante <= 0 
                                  ? 'bg-orange-500/20 text-orange-500'
                                  : 'bg-emerald-500/10 text-emerald-500'
                              }`}>
                                {stockVariante} uds.
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-[var(--surface-border)] sm:flex sm:items-center">
                              <button 
                                onClick={() => {
                                  setSelectedProduct({ ...item, isVariant: true });
                                  setKardexFilter(String(v.id_variante));
                                  setMovTargetVariant(String(v.id_variante));
                                  setActiveTab('kardex');
                                  setShowNewMovement(false);
                                  setIsEditModalOpen(true);
                                }}
                                className="py-1.5 px-2 text-[10px] font-bold bg-blue-500 hover:bg-blue-600 text-white rounded-md flex items-center justify-center gap-1"
                              >
                                <History size={12} /> Kardex
                              </button>
                              <button 
                                onClick={() => handlePrintLabel({ ...item, id_variante: v.id_variante, nombre: v.nombre_variante, nombre_variante: v.nombre_variante, codigo_barras: v.codigo_barras })}
                                className="py-1.5 px-2 text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-foreground rounded-md flex items-center justify-center gap-1"
                              >
                                <Printer size={12} /> Etiqueta
                              </button>
                              <button 
                                onClick={() => openDefectuosoModal({ ...item, id_variante: v.id_variante, nombre: v.nombre_variante })}
                                className="py-1.5 px-2 text-[10px] font-bold bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 rounded-md flex items-center justify-center gap-1"
                              >
                                <AlertTriangle size={12} /> Falla
                              </button>
                              <button 
                                onClick={() => handleSepararVariante(v)}
                                className="py-1.5 px-2 text-[10px] font-bold bg-purple-100 hover:bg-purple-200 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 rounded-md flex items-center justify-center gap-1"
                                title="Retirar variante y dejarla como producto normal independiente"
                              >
                                <Split size={12} /> Separar
                              </button>
                              <button 
                                onClick={() => handleEliminarVariante(v)}
                                className="py-1.5 px-2 text-[10px] font-bold bg-red-100 hover:bg-red-200 dark:bg-red-500/20 text-red-600 dark:text-red-400 rounded-md flex items-center justify-center gap-1 col-span-2 sm:col-span-1"
                                title="Eliminar variante"
                              >
                                <Trash2 size={12} /> Eliminar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      </>
                    ) : (
                      <div className="text-sm text-foreground-muted p-2 text-center bg-white dark:bg-black/20 rounded-lg border border-[var(--surface-border)]">
                        No se encontraron variantes activas para este producto.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </React.Fragment>
        ))
      )}
    </div>

<table className="w-full text-left border-collapse hidden md:table">
            <thead>
              <tr className="border-b border-[var(--surface-border)] bg-white dark:bg-black/40">
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider w-16 text-center">Foto</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Código</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Producto</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Categoría</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Proveedor</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">P. Compra</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">P. Venta</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">P. Mayor</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider text-center">Stock</th>
                <th className="p-4 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--surface-border)]">
              {filteredInventario.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-16 text-center text-foreground-muted">
                    <div className="flex flex-col items-center justify-center opacity-70">
                      <div className="bg-slate-100 dark:bg-white/5 p-5 rounded-full mb-4 inline-flex">
                        <PackageSearch size={48} className="text-foreground-muted" />
                      </div>
                      <p className="text-lg font-medium">No se encontraron productos en esta tienda.</p>
                      <p className="text-sm mt-1">Prueba con otros términos de búsqueda.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredInventario.map((item) => (
                  <React.Fragment key={item.id_inventario}>
                    <tr className="hover:bg-slate-100 dark:hover:bg-white/5 transition-colors group">
                      <td className="p-4">
                        <div className="w-10 h-10 rounded overflow-hidden bg-white dark:bg-black/40 border border-[var(--surface-border)] flex items-center justify-center">
                          {item.imagen_1 || logoFallbackState ? (
                            <img src={item.imagen_1 || logoFallbackState} alt="Producto" className="w-full h-full object-cover" />
                          ) : (
                            <PackageSearch size={18} className="text-foreground-muted" />
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-foreground-muted font-mono text-sm">{item.codigo_barras || '-'}</td>
                      <td className="p-4 font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          {item.nombre}
                          {item.es_variable && (
                            <button
                              type="button"
                              onClick={() => toggleRow(item.id_producto)}
                              className={`flex items-center justify-center p-1.5 rounded-md transition-colors ${
                                expandedRows.includes(item.id_producto)
                                  ? 'bg-purple-500 text-white shadow-md shadow-purple-500/20' 
                                  : 'bg-purple-500/10 text-purple-500 hover:bg-purple-500/20'
                              }`}
                              title="Ver variantes"
                            >
                              <Merge size={16} className={`transition-transform duration-300 ${expandedRows.includes(item.id_producto) ? 'rotate-180' : ''}`} />
                            </button>
                          )}
                        </div>
                      </td>
                    <td className="p-4 text-foreground-muted text-sm">
                      <div>{item.categoria}</div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                        <MapPin size={11} className="text-amber-500 shrink-0" />
                        <span className="truncate max-w-[140px]">{item.ubicacion || 'Sin Ubicación'}</span>
                      </div>
                    </td>
                    <td className="p-4 text-foreground-muted text-sm">{item.proveedor || '-'}</td>
                    <td className="p-4 text-foreground-muted font-medium text-sm">L. {(item.precio_compra || 0).toFixed(2)}</td>
                    <td className="p-4 text-emerald-300 font-bold">L. {item.precio_venta.toFixed(2)}</td>
                    <td className="p-4 text-cyan-300 font-medium text-sm">L. {(item.precio_tecnico || 0).toFixed(2)}</td>
                    <td className="p-4 text-center">
                      {item.es_servicio ? (
                        <div className="inline-block px-3 py-1 rounded-full font-bold text-sm bg-amber-500/10 text-amber-500 border border-amber-500/20">
                          Servicio
                        </div>
                      ) : (
                        <div className={`inline-block px-3 py-1 rounded-full font-bold text-sm ${
                          item.stock <= 0 
                            ? 'bg-orange-500/20 text-orange-500 border border-orange-500/30'
                            : item.stock <= item.stock_minimo 
                              ? 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 border border-yellow-500/30' 
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {item.stock}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-center relative">
                      <button 
                        onClick={() => setActiveMenuId(activeMenuId === item.id_producto ? null : item.id_producto)} 
                        className="p-2 rounded-full hover:bg-white/10 text-foreground-muted transition-colors"
                      >
                        <MoreVertical size={18}/>
                      </button>
                      
                      {activeMenuId === item.id_producto && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setActiveMenuId(null)}></div>
                          <div className="absolute right-8 top-10 w-48 bg-background rounded-lg shadow-xl z-20 border border-[var(--surface-border)] overflow-hidden animate-in zoom-in-95 duration-100">
                            <button onClick={() => openEditModal(item)} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors">
                              <Eye size={16} className="mr-3 text-blue-400"/> Ver / Editar
                            </button>
                            {!item.es_servicio && (
                              <button onClick={() => openDefectuosoModal(item)} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors">
                                <AlertTriangle size={16} className="mr-3 text-orange-400"/> Reportar Defectuoso
                              </button>
                            )}
                            <button onClick={() => { setActiveMenuId(null); setMergeProduct(item); setIsMergeModalOpen(true); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-purple-900/50 w-full text-left transition-colors">
                              <Merge size={16} className="mr-3 text-purple-400"/> Unificar con otros (Merge)
                            </button>
                            <button onClick={() => { setActiveMenuId(null); handleSearchGlobal(item); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors">
                                <MapPin size={16} className="mr-3 text-blue-500"/> Disponibilidad Global
                            </button>
                            <button onClick={() => { setActiveMenuId(null); handlePrintLabel(item); }} className="flex items-center px-4 py-3 text-sm text-foreground hover:bg-emerald-900/50 w-full text-left transition-colors">
                              <Printer size={16} className="mr-3 text-foreground-muted"/> Imprimir Etiqueta
                            </button>
                            <button 
                              onClick={() => { 
                                setActiveMenuId(null); 
                                handleSincronizarStock(item.id_producto); 
                              }} 
                              className="flex items-center px-4 py-3 text-sm text-blue-500 dark:text-blue-400 hover:bg-blue-500/10 w-full text-left transition-colors font-medium border-t border-[var(--surface-border)]"
                            >
                              <RefreshCw size={16} className={`mr-3 text-blue-500 shrink-0 ${syncingStockId === item.id_producto ? 'animate-spin' : ''}`}/> 
                              🔄 Sincronizar Stock
                            </button>
                            {item.eliminado ? (
                              <button 
                                onClick={async () => {
                                  setActiveMenuId(null);
                                  if (confirm(`¿Deseas restaurar el producto "${item.nombre}" al inventario activo?`)) {
                                    setLoading(true);
                                    const res = await restaurarProducto(item.id_producto, Number(activeStoreId));
                                    if (res.success) {
                                      alert(`¡Producto restaurado con éxito! Código: ${res.codigo_asignado || item.codigo_barras}${res.warning ? `\n\nAviso: ${res.warning}` : ''}`);
                                      await loadData();
                                    } else {
                                      alert(res.error || "Error al restaurar");
                                      setLoading(false);
                                    }
                                  }
                                }} 
                                className="flex items-center px-4 py-3 text-sm text-emerald-500 hover:bg-emerald-500/10 w-full text-left transition-colors border-t border-gray-800 font-semibold"
                              >
                                <RotateCcw size={16} className="mr-3 text-emerald-500"/> Restaurar Producto
                              </button>
                            ) : (
                              <button onClick={() => handleDeleteProducto(item.id_producto)} className="flex items-center px-4 py-3 text-sm text-red-400 hover:bg-rose-400/10 w-full text-left transition-colors border-t border-gray-800">
                                <Trash2 size={16} className="mr-3"/> Eliminar
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                  
                  {/* Variantes Expandidas */}
                  {item.es_variable && expandedRows.includes(item.id_producto) && (
                    <tr className="bg-purple-500/5 border-l-4 border-l-purple-500">
                      <td colSpan={9} className="p-0">
                        <div className="px-16 py-4">
                          <h4 className="text-sm font-bold text-purple-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                            <Merge size={16} /> Variantes de {item.nombre}
                          </h4>
                          <div className="grid gap-3">
                            {item.variantes && item.variantes.length > 0 ? (
                              <>
                                {(item.stock_padre || 0) > 0 && (
                                  <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/30 p-3 rounded-lg shadow-sm mb-1">
                                    <div className="flex items-center gap-4">
                                      <span className="font-mono text-xs bg-amber-500/20 text-amber-800 dark:text-amber-200 px-2 py-1 rounded">{item.codigo_barras || 'Sin código'}</span>
                                      <span className="font-semibold text-amber-700 dark:text-amber-300">{item.nombre} <span className="text-[10px] uppercase opacity-70 font-bold">(Stock Base Sin Asignar)</span></span>
                                    </div>
                                    <div className="flex items-center gap-6">
                                      <div className="flex flex-col items-end">
                                        <span className="text-[10px] text-amber-700/70 dark:text-amber-300/70 uppercase font-bold">Precio Venta</span>
                                        <span className="text-amber-600 dark:text-amber-400 font-bold text-sm">L. {Number(item.precio_venta).toFixed(2)}</span>
                                      </div>
                                      <div className="px-3 py-1.5 rounded-full font-bold text-xs flex items-center gap-2 bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                        <Package size={14} />
                                        {item.stock_padre} unidades
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <button 
                                          onClick={() => {
                                            setSelectedProduct({ ...item, isVariant: false });
                                            setKardexFilter('base');
                                            setMovTargetVariant('base');
                                            setActiveTab('kardex');
                                            setShowNewMovement(false);
                                            setIsEditModalOpen(true);
                                          }}
                                          className="px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg flex items-center gap-1 transition-colors shadow-sm shadow-amber-600/20"
                                          title="Kardex Principal"
                                        >
                                          <History size={14} /> Kardex
                                        </button>
                                        <button 
                                          onClick={() => handlePrintLabel(item)}
                                          className="px-3 py-1.5 text-xs font-bold bg-amber-500/20 text-amber-800 dark:text-amber-200 rounded-lg flex items-center gap-1 transition-colors"
                                          title="Imprimir Etiqueta"
                                        >
                                          <Printer size={14} /> Etiqueta
                                        </button>
                                        <button 
                                          onClick={() => openDefectuosoModal(item)}
                                          className="px-3 py-1.5 text-xs font-bold bg-orange-500/20 text-orange-600 dark:text-orange-400 rounded-lg flex items-center gap-1 transition-colors"
                                          title="Reportar Defectuoso"
                                        >
                                          <AlertTriangle size={14} /> Defectuoso
                                        </button>
                                        <button 
                                          onClick={() => handleSincronizarStock(item.id_producto)}
                                          disabled={syncingStockId === item.id_producto}
                                          className="px-3 py-1.5 text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50"
                                          title="Sincronizar Stock Base con Kardex"
                                        >
                                          <RefreshCw size={14} className={syncingStockId === item.id_producto ? "animate-spin" : ""} /> Sincronizar
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                                {item.variantes.map((v: any) => {
                                const stockVariante = v.stock || 0;
                                return (
                                  <div key={v.id_variante} className="flex items-center justify-between bg-background border border-[var(--surface-border)] p-3 rounded-lg shadow-sm">
                                    <div className="flex items-center gap-4">
                                      <span className="font-mono text-xs bg-muted px-2 py-1 rounded text-muted-foreground">{v.codigo_barras || 'Sin código'}</span>
                                      <span className="font-semibold">{v.nombre_variante}</span>
                                    </div>
                                    <div className="flex items-center gap-6">
                                      <div className="flex flex-col items-end">
                                        <span className="text-[10px] text-muted-foreground uppercase font-bold">Precio Venta</span>
                                        <span className="text-emerald-400 font-bold text-sm">L. {Number(v.precio_venta).toFixed(2)}</span>
                                      </div>
                                      <div className={`px-3 py-1.5 rounded-full font-bold text-xs flex items-center gap-2 ${
                                        stockVariante <= 0 
                                          ? 'bg-orange-500/20 text-orange-500'
                                          : 'bg-emerald-500/10 text-emerald-500'
                                      }`}>
                                        <Package size={14} />
                                        {stockVariante} unidades
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <button 
                                          onClick={() => {
                                            setSelectedProduct({ ...item, isVariant: true });
                                            setKardexFilter(String(v.id_variante));
                                            setMovTargetVariant(String(v.id_variante));
                                            setActiveTab('kardex');
                                            setShowNewMovement(false);
                                            setIsEditModalOpen(true);
                                          }}
                                          className="px-2.5 py-1.5 text-xs font-bold bg-blue-500 hover:bg-blue-600 text-white rounded-lg flex items-center gap-1 transition-colors shadow-sm shadow-blue-500/20"
                                          title="Kardex de Variante"
                                        >
                                          <History size={13} /> Kardex
                                        </button>
                                        <button 
                                          onClick={() => handlePrintLabel({ ...item, id_variante: v.id_variante, nombre: v.nombre_variante, nombre_variante: v.nombre_variante, codigo_barras: v.codigo_barras })}
                                          className="px-2.5 py-1.5 text-xs font-bold bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-foreground rounded-lg flex items-center gap-1 transition-colors"
                                          title="Imprimir Etiqueta"
                                        >
                                          <Printer size={13} /> Etiqueta
                                        </button>
                                        <button 
                                          onClick={() => openDefectuosoModal({ ...item, id_variante: v.id_variante, nombre: v.nombre_variante })}
                                          className="px-2.5 py-1.5 text-xs font-bold bg-orange-100 hover:bg-orange-200 dark:bg-orange-500/20 dark:hover:bg-orange-500/30 text-orange-600 dark:text-orange-400 rounded-lg flex items-center gap-1 transition-colors"
                                          title="Reportar Defectuoso"
                                        >
                                          <AlertTriangle size={13} /> Defectuoso
                                        </button>
                                        <button 
                                          onClick={() => handleSepararVariante(v)}
                                          className="px-2.5 py-1.5 text-xs font-bold bg-purple-100 hover:bg-purple-200 dark:bg-purple-500/20 dark:hover:bg-purple-500/30 text-purple-600 dark:text-purple-400 rounded-lg flex items-center gap-1 transition-colors"
                                          title="Retirar variante y convertir en producto normal independiente"
                                        >
                                          <Split size={13} /> Separar
                                        </button>
                                        <button 
                                          onClick={() => handleSincronizarStock(item.id_producto, v.id_variante)}
                                          disabled={syncingStockId === `${item.id_producto}-${v.id_variante}`}
                                          className="px-2.5 py-1.5 text-xs font-bold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50"
                                          title="Sincronizar Stock de Variante con Kardex"
                                        >
                                          <RefreshCw size={13} className={syncingStockId === `${item.id_producto}-${v.id_variante}` ? "animate-spin" : ""} /> Sincronizar
                                        </button>
                                        <button 
                                          onClick={() => handleEliminarVariante(v)}
                                          className="px-2.5 py-1.5 text-xs font-bold bg-red-100 hover:bg-red-200 dark:bg-red-500/20 dark:hover:bg-red-500/30 text-red-600 dark:text-red-400 rounded-lg flex items-center gap-1 transition-colors"
                                          title="Eliminar variante permanentemente"
                                        >
                                          <Trash2 size={13} /> Eliminar
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                              </>
                            ) : (
                              <div className="text-sm text-foreground-muted p-4 text-center bg-white dark:bg-black/20 rounded-lg border border-[var(--surface-border)]">
                                No se encontraron variantes activas para este producto.
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                  ))
                )}
            </tbody>
          </table>
        </>
  ), [filteredInventario, activeMenuId, expandedRows]);
  
  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Catálogo de Inventario</h1>
          <p className="text-[var(--foreground-muted)]">Control estricto de Kardex y Existencias</p>
        </div>
      </div>

      <div className="flex border-b border-[var(--surface-border)] mt-2">
        <button 
          onClick={() => setActiveMainTab('estandar')}
          className={`py-2 px-6 font-semibold transition-colors border-b-2 ${activeMainTab === 'estandar' ? 'border-primary text-primary' : 'border-transparent text-foreground-muted hover:text-foreground-muted'}`}
        >
          Inventario Estándar
        </button>
        <button 
          onClick={() => setActiveMainTab('mayorista')}
          className={`py-2 px-6 font-semibold transition-colors border-b-2 ${activeMainTab === 'mayorista' ? 'border-orange-500 text-orange-500' : 'border-transparent text-foreground-muted hover:text-foreground-muted'}`}
        >
          Pantallas Mayoristas (Knijico)
        </button>
        <button 
          onClick={() => setActiveMainTab('defectuosos')}
          className={`py-2 px-6 font-semibold transition-colors border-b-2 ${activeMainTab === 'defectuosos' ? 'border-red-500 text-red-500' : 'border-transparent text-foreground-muted hover:text-foreground-muted'}`}
        >
          Historial Defectuosos
        </button>
        <button 
          onClick={() => setActiveMainTab('traslados')}
          className={`py-2 px-6 font-semibold transition-colors border-b-2 ${activeMainTab === 'traslados' ? 'border-blue-500 text-blue-500' : 'border-transparent text-foreground-muted hover:text-foreground-muted'}`}
        >
          Traslados (Carrito)
        </button>
        <button 
          onClick={() => setActiveMainTab('auditoria')}
          className={`py-2 px-6 font-semibold transition-colors border-b-2 cursor-pointer ${
            activeMainTab === 'auditoria' 
              ? 'border-purple-600 text-purple-700 dark:border-purple-400 dark:text-purple-300' 
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Auditoría de Inventario
        </button>
      </div>

      {/* RENDER INVENTARIO ESTANDAR */}
      {activeMainTab === 'estandar' && (
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-4 w-full">
          <div className="flex flex-col sm:flex-row w-full items-stretch sm:items-center gap-3">
            {/* Filtro por Categoría */}
            <div className="relative flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <Filter size={18} className="absolute left-3 top-3 text-foreground-muted pointer-events-none" />
                <input
                  list="categorias-list"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  placeholder="Todas las categorías..."
                  className="bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg pl-10 pr-7 py-2 text-foreground focus:outline-none focus:border-primary transition-colors w-full sm:w-44 text-sm"
                />
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("")}
                    className="absolute right-2 top-2.5 text-foreground-muted hover:text-foreground transition-colors"
                    title="Limpiar categoría"
                  >
                    <X size={15} />
                  </button>
                )}
                <datalist id="categorias-list">
                  {categoriasList.map(c => (
                    <option key={c.id_categoria} value={c.nombre_categoria} />
                  ))}
                </datalist>
              </div>
              <button onClick={() => setIsCatModalOpen(true)} className="p-2 border border-[var(--surface-border)] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors shrink-0" title="Gestionar Categorías">
                <Package size={18} />
              </button>
            </div>

            {/* Filtro por Ubicación */}
            <div className="relative flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <MapPin size={18} className="absolute left-3 top-3 text-foreground-muted pointer-events-none" />
                <input
                  list="ubicaciones-list"
                  value={selectedUbicacion}
                  onChange={(e) => setSelectedUbicacion(e.target.value)}
                  placeholder="Todas las ubicaciones..."
                  className="bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg pl-10 pr-7 py-2 text-foreground focus:outline-none focus:border-primary transition-colors w-full sm:w-44 text-sm"
                />
                {selectedUbicacion && (
                  <button
                    type="button"
                    onClick={() => setSelectedUbicacion("")}
                    className="absolute right-2 top-2.5 text-foreground-muted hover:text-foreground transition-colors"
                    title="Limpiar ubicación"
                  >
                    <X size={15} />
                  </button>
                )}
                <datalist id="ubicaciones-list">
                  <option value="Sin Ubicación" />
                  {ubicacionesList.map(u => (
                    <option key={u.id_ubicacion} value={u.nombre_ubicacion} />
                  ))}
                </datalist>
              </div>
              <button 
                onClick={() => {
                  setUbEditId(null);
                  setUbFormName("");
                  setIsUbModalOpen(true);
                }} 
                className="p-2 border border-[var(--surface-border)] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors shrink-0" 
                title="Añadir / Gestionar Ubicación"
              >
                <MapPin size={18} />
              </button>
            </div>
            <div className="relative w-full flex-1 min-w-[200px]">
              <Search size={18} className="absolute left-3 top-3 text-foreground-muted" />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value.replace(/PRD'/ig, "PRD-"))}
                placeholder="Buscar modelo o código..."
                className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg pl-10 pr-4 py-2 text-sm text-foreground focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          <label className="flex items-center space-x-2 text-foreground-muted text-sm cursor-pointer hover:text-foreground transition-colors shrink-0">
            <input 
              type="checkbox" 
              checked={showDeleted}
              onChange={(e) => setShowDeleted(e.target.checked)}
              className="rounded bg-white dark:bg-black/50 border-[var(--surface-border)] text-red-500 focus:ring-red-500"
            />
            <span>Ver Eliminados</span>
          </label>
          <button 
            onClick={() => {
              setPendingAction(() => () => setIsModalOpen(true));
              setShowPinModal(true);
            }}
            className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-emerald-600/20 shrink-0"
          >
            <Plus size={18} />
            <span>Crear Producto</span>
          </button>
          <button 
            onClick={() => setIsDuplicatesModalOpen(true)}
            className="flex items-center space-x-2 bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-purple-600/20"
            title="Detectar Duplicados Mágicamente"
          >
            <Merge size={18} />
            <span>Detectar Duplicados</span>
          </button>
          <button 
            onClick={() => setIsPapeleraOpen(true)}
            className="flex items-center space-x-2 bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-rose-600/20"
            title="Papelera / Restaurar Productos y Variantes Eliminadas"
          >
            <Trash2 size={18} />
            <span>Papelera</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 mb-4 text-red-400 bg-rose-400/10 border border-red-500/20 rounded-lg">
          {errorMsg}
        </div>
      )}

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-[var(--surface-border)] rounded-xl p-4 flex items-center shadow-lg shadow-black/20">
          <div className="bg-emerald-500/20 p-3 rounded-lg text-blue-600 dark:text-blue-400 mr-4 border border-emerald-500/20">
            <PackageSearch size={24} />
          </div>
          <div>
            <p className="text-sm text-foreground-muted font-medium">Total Productos</p>
            <p className="text-2xl font-bold text-foreground">{inventario.length}</p>
          </div>
        </div>
        
        <div className="bg-blue-900/10 border border-[var(--surface-border)] rounded-xl p-4 flex items-center shadow-lg shadow-black/20">
          <div className="bg-blue-500/20 p-3 rounded-lg text-blue-400 mr-4 border border-blue-500/20">
            <PackageSearch size={24} />
          </div>
          <div>
            <p className="text-sm text-foreground-muted font-medium">Valor Inventario</p>
            <p className="text-2xl font-bold text-foreground">L. {inventario.reduce((sum, item) => sum + (item.precio_compra * item.stock), 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-10 text-foreground-muted">Cargando inventario estándar...</div>
      ) : (
        <div className="glass-panel rounded-xl overflow-visible">
          {renderedTable}
        </div>
      )}

      {/* Modal Ver / Editar / Kardex */}
      {isEditModalOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-4xl rounded-2xl overflow-hidden border-t border-emerald-500/20 shadow-2xl flex flex-col max-h-[90vh]">
            
            {/* Header / Tabs */}
            <div className="bg-white dark:bg-black/40 px-6 pt-6 border-b border-[var(--surface-border)]">
              <h2 className="text-2xl font-bold text-foreground mb-6">
                Producto: <span className="text-blue-600 dark:text-blue-400">{selectedProduct.nombre}</span>
              </h2>
              <div className="flex space-x-6">
                {!selectedProduct?.isVariant && (
                  <button 
                    onClick={() => setActiveTab('detalles')}
                    className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'detalles' ? 'border-emerald-500 text-blue-600 dark:text-blue-400' : 'border-transparent text-foreground-muted hover:text-foreground'}`}
                  >
                    Detalles del Producto
                  </button>
                )}
                <button 
                  onClick={() => setActiveTab('kardex')}
                  className={`flex items-center space-x-2 pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'kardex' ? 'border-emerald-500 text-blue-600 dark:text-blue-400' : 'border-transparent text-foreground-muted hover:text-foreground'}`}
                >
                  <History size={16} />
                  <span>Kardex (Historial)</span>
                </button>
              </div>
            </div>

            {/* Content Area */}
            <div className="p-6 overflow-y-auto flex-1">
              
              {activeTab === 'detalles' && (
                <ProductEditForm
                  product={selectedProduct}
                  categorias={categorias}
                  proveedoresList={proveedoresList}
                  ubicacionesList={ubicacionesList}
                  activeStoreId={activeStoreId!}
                  onSave={() => {
                    setIsEditModalOpen(false);
                    loadData();
                  }}
                  onCancel={() => setIsEditModalOpen(false)}
                />
              )}

              {activeTab === 'kardex' && (
                <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        {(() => {
                          const currentVar = kardexFilter !== 'all' && kardexFilter !== 'base' 
                            ? selectedProduct.variantes?.find((v: any) => String(v.id_variante) === String(kardexFilter))
                            : null;
                          const displayCode = currentVar 
                            ? (currentVar.codigo_barras || `VAR${currentVar.id_variante}`) 
                            : (selectedProduct.codigo_barras || 'Sin código');
                          
                          return (
                            <>
                              <span className="font-mono text-xs bg-slate-100 dark:bg-black/40 text-foreground-muted px-2 py-1 rounded">
                                {displayCode}
                              </span>
                              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                                currentVar 
                                  ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20' 
                                  : kardexFilter === 'base'
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              }`}>
                                {currentVar 
                                  ? `Variante: ${currentVar.nombre_variante}` 
                                  : kardexFilter === 'base'
                                    ? `Stock Base (Sin Asignar)`
                                    : `Producto: ${selectedProduct.nombre}`}
                              </span>
                            </>
                          );
                        })()}
                        {selectedProduct.es_variable && kardexFilter === 'all' && (
                          <span className="text-[10px] bg-purple-500/20 text-purple-600 dark:text-purple-400 font-bold px-2 py-0.5 rounded border border-purple-500/30">
                            Consolidado (Base + Variantes)
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-foreground-muted">
                        Stock Actual en Sistema {kardexFilter === 'base' ? '(Stock Base)' : kardexFilter === 'all' ? '(Total Consolidado)' : '(Variante)'}:
                      </p>
                      <p className="text-3xl font-bold text-foreground">
                        {selectedProduct.es_servicio ? 'Ilimitado' : (
                          kardexFilter === 'base'
                            ? (selectedProduct.stock_padre ?? selectedProduct.stock ?? 0)
                            : kardexFilter === 'all'
                              ? (selectedProduct.stock ?? 0)
                              : (selectedProduct.variantes?.find((v: any) => String(v.id_variante) === kardexFilter)?.stock ?? selectedProduct.stock ?? 0)
                        )} {!selectedProduct.es_servicio && <span className="text-sm text-emerald-600 dark:text-emerald-500 font-normal">unidades</span>}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
                      {!selectedProduct.es_servicio && (
                        <button 
                          onClick={() => handleSincronizarStock(
                            selectedProduct.id_producto,
                            kardexFilter !== 'all' && kardexFilter !== 'base' ? Number(kardexFilter) : undefined
                          )}
                          disabled={syncingStockId !== null}
                          className="bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 px-3 py-2 rounded-lg font-medium transition-colors text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                          title="Sincronizar e igualar el stock de este producto con el último saldo del Kardex"
                        >
                          <RefreshCw size={13} className={syncingStockId ? "animate-spin" : ""} />
                          <span>{syncingStockId ? "Sincronizando..." : "🔄 Sincronizar Stock"}</span>
                        </button>
                      )}

                      {(selectedProduct.es_variable || (selectedProduct.variantes && selectedProduct.variantes.length > 0) || kardexHistory.some(k => k.id_variante)) && (
                        <div className="flex items-center gap-2">
                          <label className="text-xs font-semibold text-foreground-muted whitespace-nowrap">Filtrar:</label>
                          <select 
                            value={kardexFilter}
                            onChange={(e) => {
                              setKardexFilter(e.target.value);
                              if (e.target.value !== 'all') {
                                setMovTargetVariant(e.target.value);
                              }
                            }}
                            className="bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-1.5 text-xs text-foreground font-semibold focus:outline-none focus:border-purple-500"
                          >
                            <option value="all">🔍 Todos los movimientos</option>
                            <option value="base">📦 Solo Stock Base</option>
                            {selectedProduct.variantes?.map((v: any) => (
                              <option key={v.id_variante} value={String(v.id_variante)}>
                                🏷️ {v.nombre_variante} ({v.codigo_barras || `VAR${v.id_variante}`})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {!showNewMovement && !selectedProduct.es_servicio && (
                        <button 
                          onClick={() => setShowNewMovement(true)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-emerald-600/20 text-xs"
                        >
                          + Nuevo Movimiento
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Nuevo Movimiento Panel */}
                  {showNewMovement && (
                    <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-500/20 rounded-xl p-5 animate-in slide-in-from-top-4 duration-300">
                      <h3 className="text-lg font-bold text-foreground mb-4 flex items-center"><Lock size={18} className="mr-2 text-blue-600 dark:text-blue-400"/> Registrar Movimiento Auditado</h3>
                      
                      {movError && (
                        <div className="mb-4 p-3 rounded-lg bg-rose-400/10 border border-red-500/20 text-red-400 text-sm">
                          {movError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                        {selectedProduct.es_variable && (
                          <div className="md:col-span-4">
                            <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Destino del Ajuste *</label>
                            <select 
                              value={movTargetVariant} 
                              onChange={(e) => setMovTargetVariant(e.target.value)}
                              className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-emerald-500 outline-none text-sm font-semibold"
                            >
                              <option value="base">📦 Stock Base (Sin Asignar)</option>
                              {selectedProduct.variantes?.map((v: any) => (
                                <option key={v.id_variante} value={String(v.id_variante)}>
                                  🏷️ Variante: {v.nombre_variante} ({v.codigo_barras || `VAR${v.id_variante}`})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div>
                          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Tipo</label>
                          <select 
                            value={movData.tipo} onChange={(e) => {
                              const t = e.target.value as any;
                              let c = movData.cantidad;
                              if (t === 'Salida' && selectedProduct && c > selectedProduct.stock) c = selectedProduct.stock;
                              setMovData({...movData, tipo: t, cantidad: c});
                            }}
                            className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-emerald-500 outline-none"
                          >
                            <option value="Entrada">Entrada (+)</option>
                            <option value="Salida">Salida (-)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Cantidad</label>
                          <input 
                            type="number" min="1" onKeyDown={(e) => { if (e.key === '-' || e.key === 'e' || e.key === '.') e.preventDefault(); }}
                            max={movData.tipo === 'Salida' ? selectedProduct?.stock : undefined}
                            value={movData.cantidad} 
                            onChange={(e) => {
                              let val = parseInt(e.target.value);
                              if (isNaN(val)) val = 0;
                              if (movData.tipo === 'Salida' && selectedProduct && val > selectedProduct.stock) {
                                val = selectedProduct.stock;
                              }
                              setMovData({...movData, cantidad: val});
                            }}
                            className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-emerald-500 outline-none"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Descripción / Motivo</label>
                          <input 
                            type="text" value={movData.descripcion} onChange={(e) => setMovData({...movData, descripcion: e.target.value})}
                            className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-emerald-500 outline-none"
                          />
                        </div>
                      </div>

                      <div className="border-t border-white/10 pt-4 mt-4 flex items-end gap-4">
                        <div className="flex-1">
                          <label className="block text-xs text-orange-300 uppercase tracking-wider mb-1">Contraseña de Autorización *</label>
                          <input 
                            type="password" value={movData.password} onChange={(e) => setMovData({...movData, password: e.target.value})}
                            placeholder="Ingresa tu contraseña para firmar..."
                            className="w-full bg-white dark:bg-black/40 border border-orange-500/30 rounded-lg px-3 py-2 text-foreground focus:border-orange-500 outline-none placeholder:text-foreground-muted"
                          />
                        </div>
                        <button 
                          onClick={() => setShowNewMovement(false)}
                          className="px-4 py-2 rounded-lg border border-[var(--surface-border)] text-foreground-muted hover:bg-white/5 transition-colors font-medium"
                        >
                          Cancelar
                        </button>
                        <button 
                          onClick={handleSaveMovement} disabled={savingMov}
                          className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors font-bold disabled:opacity-50"
                        >
                          {savingMov ? "Firmando..." : "Autorizar Movimiento"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Tabla del Kardex */}
                  <div className="border border-[var(--surface-border)] rounded-lg overflow-hidden bg-white dark:bg-black/20">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-white dark:bg-black/40 text-blue-600 dark:text-blue-400">
                        <tr>
                          <th className="p-3">Fecha</th>
                          <th className="p-3">Ámbito</th>
                          <th className="p-3">Tipo</th>
                          <th className="p-3 text-center">Cant.</th>
                          <th className="p-3 text-center">Stock Rest.</th>
                          <th className="p-3">Observación</th>
                          <th className="p-3">Firma / Usuario</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--surface-border)]">
                        {(() => {
                          const filteredKardex = kardexHistory.filter(k => {
                            if (kardexFilter === 'all') return true;
                            if (kardexFilter === 'base') return !k.id_variante;
                            return String(k.id_variante) === String(kardexFilter);
                          });

                          if (loadingKardex) {
                            return <tr><td colSpan={7} className="p-4 text-center text-foreground-muted">Cargando historial...</td></tr>;
                          }
                          if (filteredKardex.length === 0) {
                            return <tr><td colSpan={7} className="p-4 text-center text-foreground-muted">No hay movimientos registrados para este filtro.</td></tr>;
                          }
                          return filteredKardex.map(k => (
                            <tr key={k.id} className="hover:bg-white/5">
                              <td className="p-3 text-foreground-muted whitespace-nowrap">{new Date(k.fecha).toLocaleString()}</td>
                              <td className="p-3">
                                {k.id_variante ? (
                                  <span className="inline-flex items-center text-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 px-2 py-0.5 rounded font-bold whitespace-nowrap">
                                    🏷️ {k.nombre_variante || k.variante?.nombre_variante || `Variante #${k.id_variante}`}{k.codigo_variante ? ` (${k.codigo_variante})` : ''}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 px-2 py-0.5 rounded font-bold whitespace-nowrap">
                                    📦 Base
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <span className={`font-semibold ${k.tipo === 'Entrada' ? 'text-green-500 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>{k.tipo}</span>
                              </td>
                              <td className="p-3 text-center font-bold">{k.cantidad}</td>
                              <td className="p-3 text-center text-foreground-muted">{k.stockRestante}</td>
                              <td className="p-3 text-foreground-muted text-xs">{k.observacion}</td>
                              <td className="p-3 text-blue-600 dark:text-blue-400 font-medium">@{k.usuario}</td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            {activeTab !== 'detalles' && (
              <div className="bg-white dark:bg-black/40 p-4 border-t border-[var(--surface-border)] flex justify-end">
                <button 
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-6 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-foreground transition-colors font-medium border border-slate-200 dark:border-[var(--surface-border)]"
                >
                  Cerrar Panel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Crear Producto */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-6xl rounded-2xl p-6 border-t border-emerald-500/20 shadow-2xl flex flex-col max-h-[95vh]">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-bold text-foreground">Nuevo Producto Global</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-foreground-muted hover:text-foreground"><X size={24} /></button>
            </div>
            
            {errorMsg && (
              <div className="mb-4 p-3 rounded-lg bg-rose-400/10 border border-red-500/20 text-red-400 text-sm">
                {errorMsg}
              </div>
            )}

            <div className="overflow-y-auto flex-1 pr-2 custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
                
                <div className="md:col-span-2 relative">
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Nombre del Producto *</label>
                  <input 
                    type="text" value={formData.nombre_producto} onChange={(e) => setFormData({...formData, nombre_producto: e.target.value.toUpperCase()})}
                    className={`w-full bg-white dark:bg-black/30 border ${similarProducts.length > 0 ? 'border-yellow-500 focus:border-yellow-500' : 'border-[var(--surface-border)] focus:border-emerald-500'} rounded-lg px-4 py-2 text-foreground focus:outline-none transition-colors`}
                  />
                  {similarProducts.length > 0 && ignoredDuplicateName !== formData.nombre_producto && (
                    <div className="absolute top-full left-0 mt-2 w-full p-4 rounded-xl bg-yellow-100 dark:bg-yellow-900/95 border-2 border-yellow-400 dark:border-yellow-500 shadow-2xl z-50 animate-in fade-in slide-in-from-top-2 backdrop-blur-md">
                      <div className="flex items-start gap-3">
                        <div className="bg-yellow-200 dark:bg-yellow-800 p-2 rounded-full">
                          <AlertTriangle size={20} className="text-yellow-700 dark:text-yellow-400 shrink-0" />
                        </div>
                        <div className="flex-1 w-full overflow-hidden">
                          <p className="text-base font-bold text-yellow-800 dark:text-yellow-300">
                            {similarProducts.length === 1 ? 'Posible Duplicado Detectado' : `${similarProducts.length} Posibles Duplicados Detectados`}
                          </p>
                          <p className="text-sm text-yellow-700 dark:text-yellow-400/90 mt-0.5">Encontramos existencias muy similares en el inventario:</p>
                          
                          <div className="mt-2 space-y-2 max-h-[160px] overflow-y-auto custom-scrollbar pr-1">
                            {similarProducts.map((prod) => (
                              <div key={prod.id_producto} className="p-2.5 bg-white/70 dark:bg-black/50 rounded-lg border border-yellow-300 dark:border-yellow-700/50 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                  <p className="text-sm font-bold text-foreground line-clamp-1">{prod.nombre}</p>
                                  <div className="flex gap-4 mt-0.5 text-xs">
                                    <span className="text-foreground-muted">Cód: <strong className="text-foreground">{prod.codigo_barras || 'N/A'}</strong></span>
                                    <span className="text-foreground-muted">Stock: <strong className={prod.stock > 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>{prod.stock} unid.</strong></span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsModalOpen(false);
                                    openEditModal(prod);
                                  }}
                                  className="shrink-0 bg-yellow-500 hover:bg-yellow-600 dark:bg-yellow-500 dark:hover:bg-yellow-400 text-black px-3 py-1.5 rounded font-bold text-xs shadow transition-all active:scale-95"
                                >
                                  Editar Este
                                </button>
                              </div>
                            ))}
                          </div>
                          
                          <div className="flex items-center gap-4 mt-3">
                            <button
                              type="button"
                              onClick={() => setIgnoredDuplicateName(formData.nombre_producto)}
                              className="text-blue-600 dark:text-blue-400 text-sm font-semibold hover:underline bg-white/50 dark:bg-black/20 px-3 py-1 rounded-md"
                            >
                              Ignorar y continuar creando
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Código de Barras</label>
                  <input 
                    type="text" value={formData.codigo_barras} onChange={(e) => setFormData({...formData, codigo_barras: e.target.value.toUpperCase()})}
                    placeholder="Automático si vacío"
                    className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500 placeholder:text-foreground-muted"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Categoría *</label>
                  <select 
                    value={formData.id_categoria} onChange={(e) => setFormData({...formData, id_categoria: e.target.value})}
                    className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500 appearance-none"
                  >
                    <option value="">Seleccione...</option>
                    {categorias && categorias.map(c => <option key={c.id_categoria} value={c.id_categoria}>{c.nombre_categoria}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Proveedor</label>
                  <div className="flex gap-1">
                    <select 
                      value={formData.id_proveedor} onChange={(e) => setFormData({...formData, id_proveedor: e.target.value})}
                      className="flex-1 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500 appearance-none"
                    >
                      <option value="">Ninguno</option>
                      {proveedoresList && proveedoresList.map(p => <option key={p.id_proveedor} value={p.id_proveedor}>{p.empresa}</option>)}
                    </select>
                    <button onClick={() => setIsProvModalOpen(true)} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg transition-colors">
                      <Plus size={16} />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Precio Compra</label>
                  <input 
                    type="number" min="0" step="0.01" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={formData.precio_compra} onChange={(e) => setFormData({...formData, precio_compra: e.target.value})}
                    className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Precio Venta *</label>
                  <input 
                    type="number" min="0" step="0.01" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={formData.precio_venta} onChange={(e) => setFormData({...formData, precio_venta: e.target.value})}
                    className={`w-full bg-white dark:bg-black/30 border rounded-lg px-4 py-2 text-foreground focus:outline-none ${showVentaError ? 'border-red-500 focus:border-red-500' : 'border-[var(--surface-border)] focus:border-emerald-500'}`}
                  />
                  {showVentaError && (
                    <p className="text-red-400 text-xs mt-1">Error: Menor a compra.</p>
                  )}
                </div>

                <div>
                  <label className="flex items-center space-x-2 cursor-pointer mb-2 h-6">
                    <input type="checkbox" checked={formData.aplica_precio_tecnico} onChange={(e) => setFormData({...formData, aplica_precio_tecnico: e.target.checked})} className="form-checkbox text-emerald-600 dark:text-emerald-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-emerald-500 focus:ring-offset-gray-900" />
                    <span className="text-sm font-medium text-foreground">Habilitar Precio Mayorista</span>
                  </label>
                  <div className={`overflow-hidden transition-all duration-300 ease-in-out ${formData.aplica_precio_tecnico ? 'max-h-24 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <input 
                      type="number" min="0" step="0.01" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={formData.precio_tecnico} onChange={(e) => setFormData({...formData, precio_tecnico: e.target.value})} placeholder="Valor Mayorista (L.)..."
                      className={`w-full bg-white dark:bg-black/30 border rounded-lg px-4 py-2 text-foreground focus:outline-none ${showTecnicoError ? 'border-red-500 focus:border-red-500' : 'border-[var(--surface-border)] focus:border-emerald-500'}`}
                    />
                    {showTecnicoError && <p className="text-red-400 text-xs mt-1">Error: Menor a compra.</p>}
                  </div>
                </div>

                <div className="bg-pink-500/5 dark:bg-pink-500/10 p-3 rounded-lg border border-pink-500/30">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input type="checkbox" checked={formData.es_regalia} onChange={(e) => setFormData({...formData, es_regalia: e.target.checked})} className="form-checkbox text-pink-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-pink-500" />
                    <span className="text-sm font-bold text-pink-600 dark:text-pink-400">Es producto de Regalía</span>
                  </label>
                  <p className="text-xs text-foreground-muted mt-1 ml-6 leading-tight">Actívalo si este producto se entregará gratis como promoción de otros artículos principales.</p>
                </div>

                <div className="bg-purple-500/5 dark:bg-purple-500/10 p-3 rounded-lg border border-purple-500/30 col-span-1 md:col-span-2">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input type="checkbox" checked={formData.es_variable} onChange={(e) => setFormData({...formData, es_variable: e.target.checked})} className="form-checkbox text-purple-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-purple-500" />
                    <span className="text-sm font-bold text-purple-600 dark:text-purple-400">Es producto Variable (con Variantes)</span>
                  </label>
                  <p className="text-xs text-foreground-muted mt-1 ml-6 leading-tight">Actívalo si este producto tiene múltiples diseños o variaciones bajo el mismo modelo principal.</p>
                </div>

                <div className="col-span-1 lg:col-span-4 pt-3 border-t border-[var(--surface-border)] mt-2">
                  <h3 className="text-sm font-semibold text-foreground mb-2">Datos Locales (Esta Tienda)</h3>
                </div>

                {formData.es_variable ? (
                  <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                    <p className="text-xs text-purple-600 dark:text-purple-400 font-semibold leading-tight">
                      ℹ️ El stock inicial se define individualmente por cada variante en la sección inferior.
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Stock Inicial</label>
                    <input 
                      type="number" min="0" onKeyDown={(e) => { if (e.key === '-' || e.key === 'e' || e.key === '.') e.preventDefault(); }} value={formData.stock_inicial} onChange={(e) => setFormData({...formData, stock_inicial: e.target.value})}
                      className="w-full bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 rounded-lg px-4 py-2 text-blue-600 dark:text-blue-400 font-bold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Alerta Stock Mínimo</label>
                  <input 
                    type="number" min="0" onKeyDown={(e) => { if (e.key === '-' || e.key === 'e' || e.key === '.') e.preventDefault(); }} value={formData.stock_minimo} onChange={(e) => setFormData({...formData, stock_minimo: e.target.value})}
                    className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1 flex items-center"><MapPin size={14} className="mr-1"/> Ubicación Física</label>
                  <div className="flex gap-1">
                    <select 
                      value={formData.id_ubicacion} onChange={(e) => setFormData({...formData, id_ubicacion: e.target.value})}
                      className="flex-1 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500 appearance-none"
                    >
                      <option value="">Sin Ubicación</option>
                      {ubicacionesList.map(u => <option key={u.id_ubicacion} value={u.id_ubicacion}>{u.nombre_ubicacion}</option>)}
                    </select>
                    <button onClick={() => { setUbFormName(""); setUbEditId(null); setIsUbModalOpen(true); }} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg transition-colors" title="Crear Ubicación">
                      <Plus size={16} />
                    </button>
                    <button onClick={() => {
                        if (!formData.id_ubicacion) return alert("Seleccione una ubicación primero");
                        setUbEditId(Number(formData.id_ubicacion));
                        setUbFormName(ubicacionesList.find(u => u.id_ubicacion === Number(formData.id_ubicacion))?.nombre_ubicacion || "");
                        setIsUbModalOpen(true);
                      }} 
                      className="bg-blue-600 hover:bg-blue-500 text-foreground px-3 py-2 rounded-lg transition-colors" title="Editar Ubicación">
                      <Eye size={16} />
                    </button>
                    <button onClick={() => {
                        if (!formData.id_ubicacion) return alert("Seleccione una ubicación primero");
                        handleIntentarEliminarUbicacion(Number(formData.id_ubicacion));
                      }} 
                      className="bg-rose-500 hover:bg-rose-400 text-foreground px-3 py-2 rounded-lg transition-colors" title="Eliminar Ubicación">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {formData.es_variable && (
                  <div className="col-span-1 md:col-span-3 lg:col-span-4 mt-4 bg-purple-500/5 p-4 rounded-xl border border-purple-500/20">
                    <div className="flex justify-between items-center mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-purple-700 dark:text-purple-400">Variantes del Producto</h3>
                        <p className="text-xs text-foreground-muted">Define los diseños, modelos o colores individuales.</p>
                      </div>
                      <button 
                        type="button" 
                        onClick={() => setFormData({
                          ...formData, 
                          variantes: [
                            ...formData.variantes, 
                            { 
                              codigo_barras: '',
                              nombre_variante: '', 
                              precio_compra: formData.precio_compra || '', 
                              precio_venta: formData.precio_venta || '', 
                              precio_tecnico: formData.precio_tecnico || '', 
                              stock_inicial: '0' 
                            }
                          ]
                        })} 
                        className="bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded-lg shadow text-xs font-bold"
                      >
                        + Agregar Variante
                      </button>
                    </div>
                    
                    {formData.variantes.length === 0 ? (
                      <p className="text-xs text-center text-purple-600/70 py-4">No hay variantes agregadas. Haz clic en "+ Agregar Variante" para comenzar.</p>
                    ) : (
                      <div className="space-y-3">
                        {formData.variantes.map((v, i) => (
                          <div key={i} className="flex flex-col sm:flex-row gap-3 bg-white dark:bg-black/40 p-3 rounded-lg border border-purple-500/20 items-end flex-wrap">
                            <div className="w-full sm:w-36 flex-none">
                              <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Cód. Barras (Opcional)</label>
                              <input 
                                type="text" 
                                value={v.codigo_barras || ''} 
                                onChange={(e) => { const nv = [...formData.variantes]; nv[i].codigo_barras = e.target.value; setFormData({...formData, variantes: nv}); }} 
                                placeholder="Auto (VAR...)" 
                                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" 
                              />
                            </div>
                            <div className="flex-1 min-w-[140px]">
                              <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Nombre / Diseño *</label>
                              <input 
                                type="text" 
                                value={v.nombre_variante} 
                                onChange={(e) => { const nv = [...formData.variantes]; nv[i].nombre_variante = e.target.value.toUpperCase(); setFormData({...formData, variantes: nv}); }} 
                                placeholder="Ej. Spiderman" 
                                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground font-semibold" 
                              />
                            </div>
                            <div className="w-full sm:w-24 flex-none">
                              <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Costo Compra</label>
                              <input 
                                type="number" 
                                step="0.01" 
                                value={v.precio_compra ?? ''} 
                                onChange={(e) => { const nv = [...formData.variantes]; nv[i].precio_compra = e.target.value; setFormData({...formData, variantes: nv}); }} 
                                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" 
                              />
                            </div>
                            <div className="w-full sm:w-24 flex-none">
                              <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Precio Venta</label>
                              <input 
                                type="number" 
                                step="0.01" 
                                value={v.precio_venta} 
                                onChange={(e) => { const nv = [...formData.variantes]; nv[i].precio_venta = e.target.value; setFormData({...formData, variantes: nv}); }} 
                                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" 
                              />
                            </div>
                            <div className="w-full sm:w-24 flex-none">
                              <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">P. Mayorista</label>
                              <input 
                                type="number" 
                                step="0.01" 
                                value={v.precio_tecnico ?? ''} 
                                onChange={(e) => { const nv = [...formData.variantes]; nv[i].precio_tecnico = e.target.value; setFormData({...formData, variantes: nv}); }} 
                                placeholder="Opcional"
                                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" 
                              />
                            </div>
                            <div className="w-full sm:w-20 flex-none">
                              <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Stock Inicial</label>
                              <input 
                                type="number" 
                                value={v.stock_inicial} 
                                onChange={(e) => { const nv = [...formData.variantes]; nv[i].stock_inicial = e.target.value; setFormData({...formData, variantes: nv}); }} 
                                className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground font-bold" 
                              />
                            </div>
                            <button 
                              type="button" 
                              onClick={() => { const nv = [...formData.variantes]; nv.splice(i, 1); setFormData({...formData, variantes: nv}); }} 
                              className="bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white p-2 rounded mb-[2px] transition-colors"
                              title="Quitar Variante"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="col-span-1 lg:col-span-4 pt-3 border-t border-[var(--surface-border)] mt-2">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-3">
                    <h3 className="text-sm font-semibold text-foreground">Fotografías (Máx 4)</h3>
                    
                    {qrUrl && (
                      <div className="flex items-center space-x-4 bg-white dark:bg-black/40 px-4 py-3 rounded-lg border border-emerald-300 dark:border-emerald-500/30 shadow-inner">
                        <img src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrUrl)}`} alt="QR Code" className="w-32 h-32 bg-white p-1.5 rounded-lg shadow-md" />
                        <div className="text-sm text-foreground-muted max-w-[200px] leading-snug">
                          <span className="font-bold text-blue-600 dark:text-blue-400 block mb-1 text-base">¡Escanea aquí!</span>
                          Sube fotos directo desde tu celular a este producto.
                        </div>
                      </div>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-8 gap-2">
                    {images.map((img, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-[var(--surface-border)] group">
                        <img src={img} alt={`Preview ${idx}`} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                        <button 
                          onClick={() => removeImage(idx)}
                          className="absolute top-1 right-1 bg-black/80 hover:bg-rose-400 text-foreground rounded-full p-1 transition-colors"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    
                    {images.length < 4 && (
                      <label className="aspect-square rounded-lg border border-dashed border-emerald-300 dark:border-emerald-500/30 hover:border-emerald-500 bg-emerald-50 dark:bg-emerald-900/10 flex flex-col items-center justify-center cursor-pointer text-emerald-600 dark:text-emerald-500/70 hover:text-emerald-500 transition-colors">
                        <ImagePlus size={20} className="mb-1" />
                        <span className="text-[10px] uppercase font-bold text-center">Añadir Foto</span>
                        <input 
                          type="file" accept="image/*" multiple 
                          onChange={handleImageUpload} 
                          className="hidden" 
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex space-x-3 justify-end pt-4 border-t border-[var(--surface-border)]">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-2 rounded-lg border border-[var(--surface-border)] text-foreground-muted hover:bg-white/5 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button 
                onClick={handleSaveProduct}
                disabled={saving}
                className="px-8 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors font-medium shadow-lg shadow-emerald-600/20 disabled:opacity-50"
              >
                {saving ? "Creando..." : "Crear Producto"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Categorias */}
      {isCatModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in zoom-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-xl font-bold text-foreground">Gestionar Categorías</h3>
              <button onClick={() => setIsCatModalOpen(false)} className="text-foreground-muted hover:text-foreground">
                <X size={20} />
              </button>
            </div>
            <p className="text-xs text-foreground-muted mb-4">Configure regalías, garantías e identificadores por categoría.</p>
            <div className="flex gap-2 mb-4">
              <input 
                type="text" 
                placeholder="Nombre de nueva categoría..." 
                value={newCatName}
                onChange={e => setNewCatName(e.target.value)}
                className="flex-1 bg-[var(--surface-sunken)] border border-[var(--surface-border)] rounded-xl px-4 py-2 text-sm text-foreground outline-none focus:border-blue-500 transition-colors"
              />
              <button 
                onClick={async () => {
                  if(!newCatName.trim()) return;
                  const res = await createCategoria(newCatName.trim());
                  if(res.success && res.data) {
                    setCategoriasList(prev => [res.data, ...prev].sort((a,b) => a.nombre_categoria.localeCompare(b.nombre_categoria)));
                    setNewCatName("");
                  } else {
                    alert("Error: " + res.error);
                  }
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-sm font-bold transition-colors shadow-sm"
              >
                <Plus size={16} className="inline mr-1" />
                Crear
              </button>
            </div>

            
            <div className="overflow-y-auto flex-1 rounded-lg border border-[var(--surface-border)] divide-y divide-[var(--surface-border)]">
              {categoriasList.map((c) => (
                <div key={c.id_categoria} className="p-4 bg-white/5 dark:bg-black/10 hover:bg-black/10 dark:hover:bg-white/5 transition-colors">
                  
                  {/* Nombre */}
                  <p className="font-bold text-foreground text-sm mb-3">{c.nombre_categoria}</p>
                  
                  {/* Fila de toggles */}
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    {/* Permite Regalar */}
                    <label className="flex flex-col items-center gap-1 cursor-pointer bg-pink-500/5 hover:bg-pink-500/10 border border-pink-500/20 rounded-lg p-2 transition-colors">
                      <input 
                        type="checkbox" 
                        checked={c.aplica_regalia || false}
                        onChange={async (e) => {
                          const val = e.target.checked;
                          setCategoriasList(prev => prev.map(cat => cat.id_categoria === c.id_categoria ? { ...cat, aplica_regalia: val } : cat));
                          const res = await updateCategoriaConfig(c.id_categoria, val, c.es_regalia || false, c.solicitar_identificador || false, c.dias_garantia || 0);
                          if(!res.success) alert(res.error);
                        }}
                        className="form-checkbox text-pink-500 rounded" 
                      />
                      <span className="text-[10px] text-center text-pink-600 dark:text-pink-400 font-bold leading-tight">Permite<br/>Regalar</span>
                    </label>

                    {/* Es Regalía */}
                    <label className="flex flex-col items-center gap-1 cursor-pointer bg-cyan-500/5 hover:bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-2 transition-colors">
                      <input 
                        type="checkbox" 
                        checked={c.es_regalia || false}
                        onChange={async (e) => {
                          const val = e.target.checked;
                          setCategoriasList(prev => prev.map(cat => cat.id_categoria === c.id_categoria ? { ...cat, es_regalia: val } : cat));
                          const res = await updateCategoriaConfig(c.id_categoria, c.aplica_regalia || false, val, c.solicitar_identificador || false, c.dias_garantia || 0);
                          if(!res.success) alert(res.error);
                        }}
                        className="form-checkbox text-cyan-500 rounded" 
                      />
                      <span className="text-[10px] text-center text-cyan-600 dark:text-cyan-400 font-bold leading-tight">Dar como<br/>Regalía</span>
                    </label>

                    {/* Solicitar Identificador */}
                    <label className="flex flex-col items-center gap-1 cursor-pointer bg-amber-500/5 hover:bg-amber-500/10 border border-amber-500/20 rounded-lg p-2 transition-colors">
                      <input 
                        type="checkbox" 
                        checked={c.solicitar_identificador || false}
                        onChange={async (e) => {
                          const val = e.target.checked;
                          setCategoriasList(prev => prev.map(cat => cat.id_categoria === c.id_categoria ? { ...cat, solicitar_identificador: val } : cat));
                          const res = await updateCategoriaConfig(c.id_categoria, c.aplica_regalia || false, c.es_regalia || false, val, c.dias_garantia || 0);
                          if(!res.success) alert(res.error);
                        }}
                        className="form-checkbox text-amber-500 rounded" 
                      />
                      <span className="text-[10px] text-center text-amber-600 dark:text-amber-400 font-bold leading-tight">Solicitar<br/>IMEI</span>
                    </label>
                  </div>

                  {/* Garantía con selector de unidad */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-foreground-muted font-medium">Garantía:</span>
                    <input
                      type="number"
                      min="0"
                      defaultValue={(() => {
                        const d = c.dias_garantia || 0;
                        if (d % 365 === 0 && d > 0) return d / 365;
                        if (d % 30 === 0 && d > 0) return d / 30;
                        if (d % 7 === 0 && d > 0) return d / 7;
                        return d;
                      })()}
                      onBlur={async (e) => {
                        const num = parseInt(e.target.value) || 0;
                        const unitEl = e.target.nextElementSibling as HTMLSelectElement;
                        const unit = unitEl?.value || 'dias';
                        const dias = unit === 'anos' ? num * 365 : unit === 'meses' ? num * 30 : unit === 'semanas' ? num * 7 : num;
                        setCategoriasList(prev => prev.map(cat => cat.id_categoria === c.id_categoria ? { ...cat, dias_garantia: dias } : cat));
                        await updateCategoriaConfig(c.id_categoria, c.aplica_regalia || false, c.es_regalia || false, c.solicitar_identificador || false, dias);
                      }}
                      className="w-16 text-center bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2 py-1 text-sm text-foreground focus:outline-none focus:border-emerald-500"
                    />
                    <select
                      defaultValue={(() => {
                        const d = c.dias_garantia || 0;
                        if (d % 365 === 0 && d > 0) return 'anos';
                        if (d % 30 === 0 && d > 0) return 'meses';
                        if (d % 7 === 0 && d > 0) return 'semanas';
                        return 'dias';
                      })()}
                      className="flex-1 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2 py-1 text-sm text-foreground focus:outline-none focus:border-emerald-500"
                    >
                      <option value="dias">Días</option>
                      <option value="semanas">Semanas</option>
                      <option value="meses">Meses</option>
                      <option value="anos">Años</option>
                    </select>
                    {(c.dias_garantia || 0) > 0 && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold whitespace-nowrap">
                        = {c.dias_garantia} días
                      </span>
                    )}
                  </div>

                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Proveedor */}
      {isProvModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in zoom-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-xl font-bold text-foreground mb-4">Añadir Proveedor</h3>
            <input 
              type="text" value={newProvName} onChange={e => setNewProvName(e.target.value)}
              placeholder="Nombre de la empresa..."
              className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground mb-6 focus:border-emerald-500 outline-none"
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => setIsProvModalOpen(false)} className="px-4 py-2 rounded-lg text-foreground-muted hover:text-foreground transition-colors">Cancelar</button>
              <button onClick={handleCrearProveedor} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white font-medium transition-colors">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ubicación (Crear/Editar) */}
      {isUbModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in zoom-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-xl font-bold text-foreground mb-4">{ubEditId ? 'Editar Ubicación' : 'Añadir Ubicación'}</h3>
            <input 
              type="text" value={ubFormName} onChange={e => setUbFormName(e.target.value)}
              placeholder="Ej: Estante A1..."
              className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground mb-6 focus:border-emerald-500 outline-none"
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => setIsUbModalOpen(false)} className="px-4 py-2 rounded-lg text-foreground-muted hover:text-foreground transition-colors">Cancelar</button>
              <button onClick={ubEditId ? handleEditarUbicacion : handleCrearUbicacion} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white font-medium transition-colors">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reasignar Ubicación */}
      {isReasignModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in zoom-in duration-200">
          <div className="bg-background border border-red-500/50 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center gap-3 text-red-400 mb-4">
              <AlertTriangle size={24} />
              <h3 className="text-xl font-bold">Reasignar Productos</h3>
            </div>
            <p className="text-foreground-muted text-sm mb-6">
              Esta ubicación tiene productos asignados. Para poder eliminarla, debes seleccionar a qué ubicación transferirás dichos productos:
            </p>
            <select 
              value={ubToReasign} onChange={e => setUbToReasign(e.target.value)}
              className="w-full bg-white dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground mb-6 focus:border-red-500 outline-none"
            >
              <option value="">Seleccione ubicación destino...</option>
              {ubicacionesList.filter(u => u.id_ubicacion !== ubToDelete).map(u => (
                <option key={u.id_ubicacion} value={u.id_ubicacion}>{u.nombre_ubicacion}</option>
              ))}
            </select>
            <div className="flex justify-end gap-3">
              <button onClick={() => { setIsReasignModalOpen(false); setUbToDelete(null); }} className="px-4 py-2 rounded-lg text-foreground-muted hover:text-foreground transition-colors">Cancelar</button>
              <button 
                onClick={() => {
                  if(!ubToReasign) return alert("Selecciona un destino");
                  ejecutarEliminacionUbicacion(ubToDelete!, Number(ubToReasign));
                }} 
                className="px-4 py-2 bg-rose-500 hover:bg-rose-400 rounded-lg text-foreground font-medium transition-colors"
              >
                Reasignar y Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Reportar Defectuoso */}
      {isDefectuosoModalOpen && defProducto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-lg shadow-2xl relative">
            <div className="flex justify-between items-center mb-4 text-orange-500">
              <h3 className="text-xl font-bold flex items-center"><AlertTriangle size={20} className="mr-2"/> Reportar Defectuoso</h3>
              <button onClick={() => setIsDefectuosoModalOpen(false)} className="text-foreground-muted hover:text-foreground">
                <X size={20} />
              </button>
            </div>
            
            <p className="text-sm text-foreground-muted mb-4">
              Estás a punto de retirar stock de <strong className="text-foreground">{defProducto.nombre}</strong> por motivos de defecto.
            </p>

            {defError && (
              <div className="mb-4 p-3 rounded-lg bg-rose-400/10 border border-red-500/20 text-red-400 text-sm">
                {defError}
              </div>
            )}

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Cantidad</label>
                  <input 
                    type="number" min="1" max={defProducto.stock}
                    value={defData.cantidad}
                    onChange={(e) => {
                      let val = parseInt(e.target.value);
                      if (isNaN(val)) val = 1;
                      if (val > defProducto.stock) val = defProducto.stock;
                      setDefData({...defData, cantidad: val});
                    }}
                    className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-orange-500 outline-none"
                  />
                  <p className="text-xs text-foreground-muted mt-1">Stock disponible: {defProducto.stock}</p>
                </div>
                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Estado Físico</label>
                  <select 
                    value={defData.estado}
                    onChange={(e) => setDefData({...defData, estado: e.target.value})}
                    className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-orange-500 outline-none"
                  >
                    <option value="Pendiente" className="text-black dark:text-white dark:bg-slate-800">Pendiente</option>
                    <option value="Devuelto al Proveedor" className="text-black dark:text-white dark:bg-slate-800">Devuelto al Proveedor</option>
                    <option value="Desechado" className="text-black dark:text-white dark:bg-slate-800">Desechado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Motivo detallado</label>
                <textarea 
                  value={defData.motivo}
                  onChange={(e) => setDefData({...defData, motivo: e.target.value})}
                  rows={2}
                  className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg px-3 py-2 text-foreground focus:border-orange-500 outline-none resize-none"
                  placeholder="Especifique cuál es el fallo del producto..."
                />
              </div>

              <div className="border-t border-white/10 pt-4 mt-2">
                <label className="block text-xs text-orange-300 uppercase tracking-wider mb-1">Contraseña de Autorización *</label>
                <input 
                  type="password" value={defData.password} onChange={(e) => setDefData({...defData, password: e.target.value})}
                  placeholder="Ingresa tu contraseña para autorizar la salida..."
                  className="w-full bg-white dark:bg-black/40 border border-orange-500/30 rounded-lg px-3 py-2 text-foreground focus:border-orange-500 outline-none placeholder:text-foreground-muted"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button 
                onClick={() => setIsDefectuosoModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[var(--surface-border)] text-foreground-muted hover:bg-white/5 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button 
                onClick={async () => {
                  if(!defData.motivo.trim()) { setDefError("Debes especificar el motivo"); return; }
                  if(!defData.password) { setDefError("Debes ingresar tu contraseña"); return; }
                  
                  setSavingDef(true);
                  setDefError('');
                  
                  const res = await reportarDefectuoso(
                    activeStoreId!,
                    defProducto.id_producto,
                    defData.cantidad,
                    defData.motivo,
                    defData.estado,
                    defData.password,
                    defProducto.id_variante || undefined
                  );

                  if (res.success) {
                    setIsDefectuosoModalOpen(false);
                    loadData();
                  } else {
                    setDefError(res.error!);
                  }
                  
                  setSavingDef(false);
                }} 
                disabled={savingDef}
                className="px-6 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white transition-colors font-bold disabled:opacity-50 shadow-lg shadow-orange-600/20"
              >
                {savingDef ? "Reportando..." : "Confirmar Reporte"}
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}

      {/* AQUÍ IRÁ EL RENDER DE INVENTARIO MAYORISTA */}
      {activeMainTab === 'mayorista' && (
        <PantallasKnijicoTab
          storeId={activeStoreId!}
          pantallas={pantallasList}
          lotes={lotesKnijico}
          reload={loadKnijicoData}
          logo={logoFallbackState}
          storeName={getEffectiveLabelCompanyName()}
        />
      )}

      {activeMainTab === 'traslados' && (
        <TrasladosTab inventario={inventario} pantallasList={pantallasList} />
      )}

      {/* Global Stock Modal */}
      {isGlobalModalOpen && globalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-background border border-[var(--surface-border)] rounded-xl p-6 w-full max-w-lg shadow-2xl relative flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-xl font-bold flex items-center text-foreground">
                  <MapPin size={24} className="mr-2 text-blue-500" />
                  Disponibilidad Global
                </h3>
                <p className="text-sm text-foreground-muted mt-1">{globalProduct.nombre}</p>
                <p className="text-xs font-mono text-foreground-muted mt-1">{globalProduct.codigo_barras || 'Sin código'}</p>
              </div>
              <button onClick={() => setIsGlobalModalOpen(false)} className="text-foreground-muted hover:text-foreground bg-slate-100 dark:bg-white/10 p-2 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 pr-2">
              {loadingGlobal ? (
                <div className="flex justify-center p-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : globalStockResults.length === 0 ? (
                <div className="text-center p-8 bg-slate-50 dark:bg-black/30 rounded-lg border border-[var(--surface-border)]">
                  <p className="text-foreground-muted">Este producto no tiene stock en ninguna sucursal.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {globalStockResults.map((store, i) => {
                    const itemKey = store.id_variante ? `${store.tiendaId}-v-${store.id_variante}` : `${store.tiendaId}`;
                    return (
                      <div key={i} className={`flex flex-col gap-3 p-4 rounded-xl border ${store.tiendaId === activeStoreId ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-slate-50 dark:bg-black/30 border-[var(--surface-border)]'}`}>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-foreground text-lg">{store.nombre_tienda || store.tienda}</h4>
                              {store.es_variante && (
                                <span className="text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 px-2 py-0.5 rounded-full font-bold">
                                  🏷️ {store.nombre_variante} ({store.codigo_variante})
                                </span>
                              )}
                            </div>
                            {store.tiendaId === activeStoreId && <span className="text-xs font-bold text-emerald-500 uppercase">Sucursal Actual</span>}
                          </div>
                          <div className="text-right">
                            <span className="text-3xl font-black text-blue-500">{store.stock}</span>
                            <p className="text-xs text-foreground-muted uppercase tracking-wider font-bold">Unidades</p>
                          </div>
                        </div>
                        
                        {store.tiendaId !== activeStoreId && store.stock > 0 && (
                          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--surface-border)]">
                            <label className="text-xs font-bold text-foreground-muted uppercase">Solicitar:</label>
                            <input 
                              type="number" 
                              min={1} 
                              max={store.stock}
                              value={solicitarQuantities[itemKey] || 1}
                              onChange={(e) => setSolicitarQuantities(prev => ({ ...prev, [itemKey]: parseInt(e.target.value) }))}
                              className="w-16 bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-md px-2 py-1 text-sm text-center focus:outline-none focus:border-blue-500"
                            />
                            <button 
                              onClick={() => handleSolicitar(store.tiendaId, store.stock, store.id_variante)}
                              disabled={solicitarLoading === itemKey}
                              className="px-4 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 dark:bg-blue-900/30 dark:hover:bg-blue-800/40 dark:text-blue-400 rounded-lg text-sm font-bold transition-colors flex items-center disabled:opacity-50"
                            >
                              {solicitarLoading === itemKey ? 'Enviando...' : 'Solicitar'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            
            <div className="mt-6 pt-4 border-t border-[var(--surface-border)] flex justify-end">
              <button onClick={() => setIsGlobalModalOpen(false)} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold transition-colors shadow-lg shadow-blue-500/20">
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RENDER MODALES EXISTENTES */}
      {activeMainTab === 'defectuosos' && (
        <DefectuososTab storeId={activeStoreId!} />
      )}

      {activeMainTab === 'auditoria' && (
        <AuditoriaTab 
          activeStoreId={activeStoreId ? Number(activeStoreId) : null}
          onAuditApplied={loadData}
        />
      )}

      {/* Modal Pin Auth */}
      {showPinModal && (
        <PinAuthModal
          requiredPermission="crear_producto"
          title="Permiso Requerido"
          description="Ingrese su PIN para autorizar la creación de productos."
          onSuccess={(user) => {
            if (user?.id) {
              setCurrentUserId(Number(user.id));
            }
            setShowPinModal(false);
            if (pendingAction) {
              pendingAction();
              setPendingAction(null);
            }
          }}
          onCancel={() => {
            setShowPinModal(false);
            setPendingAction(null);
          }}
        />
      )}

      <MergeProductsModal
        isOpen={isMergeModalOpen}
        onClose={() => setIsMergeModalOpen(false)}
        parentProduct={mergeProduct}
        onRefresh={loadData}
      />

      {isDuplicatesModalOpen && (
        <DetectDuplicatesModal
          onClose={() => setIsDuplicatesModalOpen(false)}
          onSuccess={() => {
            loadData();
          }}
        />
      )}

      <PapeleraModal
        isOpen={isPapeleraOpen}
        onClose={() => setIsPapeleraOpen(false)}
        activeStoreId={Number(activeStoreId)}
        onRestored={loadData}
      />

    </div>
  );
}
