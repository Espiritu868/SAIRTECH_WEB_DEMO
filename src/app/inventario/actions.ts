"use server";

import { prisma } from "@/lib/prisma";
import os from "os";
import { resolverOAsignarPadreKnijico } from "./modelos-knijico-actions";
import { getSession, createSession } from "@/lib/auth";
import { formatHN } from "@/lib/timezone";

const VARIANT_TX_OPTIONS = { maxWait: 10000, timeout: 30000 };

async function insertKardexBatch(tx: any, kardexBatch: any[], chunkSize = 50) {
  if (!kardexBatch || kardexBatch.length === 0) return;
  for (let i = 0; i < kardexBatch.length; i += chunkSize) {
    await tx.kardex.createMany({ data: kardexBatch.slice(i, i + chunkSize) });
  }
}

async function insertInvVariantesBatch(tx: any, invBatch: any[], chunkSize = 50) {
  if (!invBatch || invBatch.length === 0) return;
  for (let i = 0; i < invBatch.length; i += chunkSize) {
    await tx.inventarioVariantes.createMany({ data: invBatch.slice(i, i + chunkSize) });
  }
}

async function resolveSessionUserId(explicitUserId?: number | string | null): Promise<number> {
  const session: any = await getSession();
  const sessionUserId = Number(session?.userId || session?.id_usuario || session?.id || 0);
  if (explicitUserId && Number(explicitUserId) > 0) {
    return Number(explicitUserId);
  }
  if (sessionUserId > 0) {
    return sessionUserId;
  }
  throw new Error("No se detectó un usuario en la sesión activa. Por favor, inicie sesión nuevamente.");
}

async function validarCodigosBarrasCruzados(
  db: any,
  params: {
    parentBarcode: string | null;
    excludeProductId?: number;
    variantes?: any[];
    esVariable?: boolean;
  }
): Promise<string | null> {
  const cleanParent = params.parentBarcode?.trim() || null;
  const incomingVariants = params.esVariable && Array.isArray(params.variantes) ? params.variantes : [];

  // 1. Validar duplicados internos dentro del mismo formulario (variante vs variante y padre vs variante)
  const seenManualVariantCodes = new Map<string, string>();
  const variantCodeEntries: Array<{ code: string; idVariante: number; nombre: string }> = [];

  for (const vari of incomingVariants) {
    const rawCode = vari?.codigo_barras?.trim();
    if (!rawCode) continue;
    const normCode = rawCode.toLowerCase();
    const varName = (vari?.nombre_variante || "Sin nombre").toString().trim();
    const varId = vari?.id_variante ? Number(vari.id_variante) : 0;

    if (cleanParent && normCode === cleanParent.toLowerCase()) {
      return `El código de barras "${rawCode}" no puede usarse simultáneamente en el producto padre y en la variante "${varName}".`;
    }
    if (seenManualVariantCodes.has(normCode)) {
      return `El código de barras "${rawCode}" está duplicado entre las variantes "${seenManualVariantCodes.get(normCode)}" y "${varName}".`;
    }
    seenManualVariantCodes.set(normCode, varName);
    variantCodeEntries.push({ code: rawCode, idVariante: varId, nombre: varName });
  }

  // 2. Validar el código del producto padre contra Productos y ProductoVariantes
  if (cleanParent) {
    const [prodMatch, varMatch] = await Promise.all([
      db.productos.findFirst({
        where: {
          codigo_barras: cleanParent,
          ...(params.excludeProductId ? { id_producto: { not: params.excludeProductId } } : {})
        },
        select: { id_producto: true, nombre_producto: true, eliminado: true }
      }),
      db.productoVariantes.findFirst({
        where: { codigo_barras: cleanParent },
        select: {
          id_variante: true,
          id_producto: true,
          nombre_variante: true,
          eliminado: true,
          Producto: { select: { nombre_producto: true } }
        }
      })
    ]);

    if (prodMatch) {
      return prodMatch.eliminado
        ? `El código de barras "${cleanParent}" ya está reservado por un producto archivado/eliminado ("${prodMatch.nombre_producto}"). Use otro código o restaure ese producto.`
        : `El código de barras "${cleanParent}" ya pertenece al producto "${prodMatch.nombre_producto}".`;
    }
    if (varMatch) {
      const parentName = varMatch.Producto?.nombre_producto || `Producto #${varMatch.id_producto}`;
      return `El código de barras "${cleanParent}" ya pertenece a la variante "${varMatch.nombre_variante}" de "${parentName}".`;
    }
  }

  // 3. Validar todos los códigos manuales de variantes contra Productos y ProductoVariantes
  if (variantCodeEntries.length > 0) {
    const codes = variantCodeEntries.map(v => v.code);
    const [prodsConCodigo, varsConCodigo] = await Promise.all([
      db.productos.findMany({
        where: { codigo_barras: { in: codes } },
        select: { id_producto: true, codigo_barras: true, nombre_producto: true, eliminado: true }
      }),
      db.productoVariantes.findMany({
        where: { codigo_barras: { in: codes } },
        select: {
          id_variante: true,
          codigo_barras: true,
          nombre_variante: true,
          eliminado: true,
          Producto: { select: { nombre_producto: true } }
        }
      })
    ]);

    for (const vEntry of variantCodeEntries) {
      const pMatch = prodsConCodigo.find(
        (p: any) => p.codigo_barras && p.codigo_barras.toLowerCase() === vEntry.code.toLowerCase()
      );
      if (pMatch) {
        return `El código de barras "${vEntry.code}" de la variante "${vEntry.nombre}" ya pertenece al producto "${pMatch.nombre_producto}".`;
      }

      const vMatch = varsConCodigo.find(
        (dbV: any) =>
          dbV.codigo_barras &&
          dbV.codigo_barras.toLowerCase() === vEntry.code.toLowerCase() &&
          dbV.id_variante !== vEntry.idVariante
      );
      if (vMatch) {
        return `El código de barras "${vEntry.code}" de la variante "${vEntry.nombre}" ya pertenece a otra variante ("${vMatch.nombre_variante}" de "${vMatch.Producto?.nombre_producto || 'otro producto'}").`;
      }
    }
  }

  return null;
}

export async function getLocalIp() {
  try {
    const interfaces = os.networkInterfaces();
    let fallbackIp = 'localhost';
    let wifiIp = null;

    for (const name of Object.keys(interfaces)) {
      const lowerName = name.toLowerCase();
      // Ignorar VMWare, WSL
      if (lowerName.includes('vmware') || lowerName.includes('wsl') || lowerName.includes('vethernet')) {
        continue;
      }

      for (const iface of interfaces[name]!) {
        if (iface.family === 'IPv4' && !iface.internal) {
          if (lowerName.includes('wi-fi') || lowerName.includes('wifi')) {
            wifiIp = iface.address;
          }
          if (iface.address.startsWith('192.168.') || iface.address.startsWith('10.')) {
            // Si es la famosa 192.168.56.1 de VirtualBox que Windows llama "Ethernet 2", la ignoramos si podemos
            if (iface.address !== '192.168.56.1') {
               fallbackIp = iface.address;
            }
          }
        }
      }
    }
    
    // Si encontramos una IP de Wi-Fi explícita, usar esa. Si no, usar la fallback.
    if (wifiIp) return wifiIp;
    return fallbackIp !== 'localhost' ? fallbackIp : 'localhost';
  } catch (error) {
    console.error("Error obtaining local IP:", error);
  }
  return 'localhost';
}

// Obtener inventario de una tienda específica
export async function updateCategoriaConfig(
  id_categoria: number, 
  aplica_regalia: boolean, 
  es_regalia: boolean,
  solicitar_identificador: boolean,
  dias_garantia: number
) {
  try {
    await prisma.categorias_Productos.update({
      where: { id_categoria },
      data: { aplica_regalia, es_regalia, solicitar_identificador, dias_garantia }
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: "Error al actualizar categoría." };
  }
}

// Mantener alias por compatibilidad con código anterior
export async function updateCategoriaRegalia(id_categoria: number, aplica_regalia: boolean, es_regalia: boolean) {
  return updateCategoriaConfig(id_categoria, aplica_regalia, es_regalia, false, 0);
}

export async function getInventario(idTienda: number | string) {
  try {
    const storeId = Number(idTienda);
    
    // Fetch company config and store for fallback logo and label company name
    const [config, tienda] = await Promise.all([
      prisma.configuracion_Empresa.findFirst(),
      prisma.tiendas.findUnique({ where: { IdTienda: storeId }, select: { nombre_etiqueta: true, Nombre: true } })
    ]);
    const logoFallback = config?.logo_base64 || null;
    const nombreEtiqueta = config?.nombre_etiqueta || tienda?.nombre_etiqueta || null;

    const inventario = await prisma.inventarioTiendas.findMany({
      where: { IdTienda: storeId },
      include: {
        Producto: {
          include: {
            Categoria: true,
            Variantes: {
              include: {
                Inventarios: {
                  where: { IdTienda: storeId }
                }
              }
            }
          }
        },
        Ubicacion: true
      },
      orderBy: { Producto: { id_producto: 'desc' } }
    });

    // Formatear para el frontend
    const data = inventario.map(inv => {
      const activeVariantes = inv.Producto.Variantes?.filter(v => !v.eliminado) || [];
      let totalStock = inv.stock;
      if (inv.Producto.es_variable) {
        const variantStock = activeVariantes.reduce((sum, v) => {
          return sum + (v.Inventarios?.[0]?.stock || 0);
        }, 0);
        totalStock = (inv.stock || 0) + variantStock;
      }

      return {
        id_inventario: inv.IdInventario,
        id_producto: inv.id_producto,
        codigo_barras: inv.Producto.codigo_barras,
        nombre: inv.Producto.nombre_producto,
        categoria: inv.Producto.Categoria?.nombre_categoria || 'Sin Categoría',
        id_categoria: inv.Producto.id_categoria,
        id_proveedor: inv.Producto.id_proveedor,
        id_ubicacion: inv.id_ubicacion,
        stock_inicial: inv.stock,
        imagen_2: inv.Producto.imagen_2 || '',
        imagen_3: inv.Producto.imagen_3 || '',
        imagen_4: inv.Producto.imagen_4 || '',
        stock: totalStock,
        stock_padre: inv.stock,
        stock_minimo: inv.stock_minimo,
        precio_compra_base: Number(inv.Producto.precio_compra),
        precio_venta_base: Number(inv.Producto.precio_venta),
        precio_compra: Number(inv.precio_compra ?? inv.Producto.precio_compra),
        precio_venta: Number(inv.precio_venta ?? inv.Producto.precio_venta),
        precio_tecnico: Number(inv.Producto.precio_tecnico || 0),
        aplica_precio_tecnico: inv.Producto.aplica_precio_tecnico || false,
        ubicacion: inv.Ubicacion?.nombre_ubicacion || 'Sin Ubicación',
        eliminado: (inv.eliminado || inv.Producto.eliminado) ?? false,
        es_servicio: inv.Producto.es_servicio || false,
        es_variable: inv.Producto.es_variable || false,
        imagen_1: inv.Producto.imagen_1 || null,
        variantes: inv.Producto.Variantes?.filter(v => !v.eliminado).map(v => ({
          id_variante: v.id_variante,
          nombre_variante: v.nombre_variante,
          codigo_barras: v.codigo_barras || '',
          precio_compra: Number(v.Inventarios?.[0]?.precio_compra || v.precio_compra || 0),
          precio_venta: Number(v.Inventarios?.[0]?.precio_venta || v.precio_venta || 0),
          precio_tecnico: Number(v.Inventarios?.[0]?.precio_tecnico || v.precio_tecnico || 0),
          stock: v.Inventarios?.[0]?.stock || 0
        })) || []
      };
    });

    return { success: true, data, logoFallback, nombreEtiqueta };
  } catch (error: any) {
    console.error("Error fetching inventario:", error);
    return { success: false, error: `No se pudo cargar el inventario: ${error?.message || String(error)}` };
  }
}

// Actualizar el stock rápidamente (+ / -) con registro obligatorio en Kardex
export async function updateStock(idInventario: number, newStock: number): Promise<{ success: boolean; error?: string }> {
  try {
    if (newStock < 0) return { success: false, error: "El stock no puede ser negativo" };

    const userId = await resolveSessionUserId();

    return await prisma.$transaction(async (tx) => {
      const inv = await tx.inventarioTiendas.findUnique({
        where: { IdInventario: idInventario }
      });

      if (!inv) return { success: false, error: "Inventario no encontrado" };

      const diff = newStock - inv.stock;
      if (diff === 0) return { success: true };

      await tx.inventarioTiendas.update({
        where: { IdInventario: idInventario },
        data: { stock: newStock }
      });

      await tx.kardex.create({
        data: {
          IdTienda: inv.IdTienda,
          id_producto: inv.id_producto,
          id_usuario: userId,
          fecha_movimiento: new Date(),
          tipo_movimiento: diff > 0 ? "ENTRADA AJUSTE" : "SALIDA AJUSTE",
          cantidad: Math.abs(diff),
          stock_restante_despues: newStock,
          referencia: `Ajuste rápido de inventario (${inv.stock} -> ${newStock})`
        }
      });

      return { success: true };
    });
  } catch (error: any) {
    console.error("Error updating stock:", error);
    return { success: false, error: "Fallo al actualizar el stock: " + (error?.message || String(error)) };
  }
}

// Obtener categorías para el formulario
export async function getCategorias() {
  try {
    const categorias = await prisma.categorias_Productos.findMany({
      orderBy: { nombre_categoria: 'asc' }
    });
    return { success: true, data: categorias };
  } catch (error) {
    return { success: false, data: [] };
  }
}

// Ubicaciones CRUD
export async function getUbicaciones(idTienda: number | string) {
  try {
    const storeId = Number(idTienda);
    const ubicaciones = await prisma.ubicaciones.findMany({
      where: { IdTienda: storeId },
      orderBy: { nombre_ubicacion: 'asc' }
    });
    return { success: true, data: ubicaciones };
  } catch (error) {
    return { success: false, data: [] };
  }
}

export async function crearUbicacion(idTienda: number | string, nombre: string) {
  try {
    const nueva = await prisma.ubicaciones.create({
      data: {
        IdTienda: Number(idTienda),
        nombre_ubicacion: nombre.toUpperCase()
      }
    });
    return { success: true, data: nueva };
  } catch (error: any) {
    return { success: false, error: "Error al crear ubicación" };
  }
}

export async function editarUbicacion(id_ubicacion: number, nombre: string) {
  try {
    const editada = await prisma.ubicaciones.update({
      where: { id_ubicacion },
      data: { nombre_ubicacion: nombre.toUpperCase() }
    });
    return { success: true, data: editada };
  } catch (error) {
    return { success: false, error: "Error al editar ubicación" };
  }
}

export async function eliminarUbicacion(id_ubicacion: number, idReasignacion: number) {
  try {
    // Reasignar productos de esta ubicación a la nueva
    await prisma.inventarioTiendas.updateMany({
      where: { id_ubicacion: id_ubicacion },
      data: { id_ubicacion: idReasignacion }
    });
    
    // Eliminar la ubicación original
    await prisma.ubicaciones.delete({
      where: { id_ubicacion: id_ubicacion }
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: "Error al eliminar y reasignar ubicación" };
  }
}

// Proveedores CRUD adicional
export async function crearProveedor(empresa: string) {
  try {
    const nuevo = await prisma.proveedores.create({
      data: {
        empresa: empresa.toUpperCase(),
        estado: 'Activo'
      }
    });
    return { success: true, data: nuevo };
  } catch (error) {
    return { success: false, error: "Error al crear proveedor" };
  }
}

// Obtener proveedores para el formulario
export async function getProveedores() {
  try {
    const proveedores = await prisma.proveedores.findMany({
      orderBy: { empresa: 'asc' }
    });
    return { success: true, data: proveedores };
  } catch (error) {
    return { success: false, data: [] };
  }
}

// Crear un producto Global y asignarle stock local
// Crear un producto Global y asignarle stock local
export async function createProducto(data: any, idTiendaActual: number): Promise<{ success: boolean; error?: string; id_producto?: number }> {
  try {
    const userId = await resolveSessionUserId(data?.id_usuario);

    // 1. Validar unicidad cruzada de códigos de barras (Productos <-> ProductoVariantes) y precargar tiendas activas
    const [barcodeError, tiendas] = await Promise.all([
      validarCodigosBarrasCruzados(prisma, {
        parentBarcode: data.codigo_barras?.trim() || null,
        variantes: data.variantes,
        esVariable: Boolean(data.es_variable)
      }),
      prisma.tiendas.findMany({ where: { Estado: 'Activo' } })
    ]);
    if (barcodeError) return { success: false, error: barcodeError };

    return await prisma.$transaction(async (tx) => {
      const kardexBatch: any[] = [];
      const invVarBatch: any[] = [];

      // 2. Transacción atómica: Crear el producto maestro
      const tempParentBarcode = data.codigo_barras?.trim() || `TEMP_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const nuevoProducto = await tx.productos.create({
        data: {
          nombre_producto: data.nombre_producto.toUpperCase().trim(),
          codigo_barras: tempParentBarcode,
          id_categoria: Number(data.id_categoria),
          precio_compra: data.precio_compra ? Number(data.precio_compra) : 0.00,
          precio_venta: Number(data.precio_venta),
          aplica_precio_tecnico: data.aplica_precio_tecnico || false,
          precio_tecnico: data.precio_tecnico ? Number(data.precio_tecnico) : 0.00,
          id_proveedor: data.id_proveedor ? Number(data.id_proveedor) : null,
          es_servicio: data.es_servicio || false,
          es_regalia: data.es_regalia || false,
          es_variable: data.es_variable || false,
          imagen_1: data.imagen_1 || null,
          imagen_2: data.imagen_2 || null,
          imagen_3: data.imagen_3 || null,
          imagen_4: data.imagen_4 || null
        }
      });

      // Si no traía código, asignar formato PRD{id}
      if (!data.codigo_barras || data.codigo_barras.trim() === "") {
        await tx.productos.update({
          where: { id_producto: nuevoProducto.id_producto },
          data: { codigo_barras: `PRD${nuevoProducto.id_producto}` }
        });
      }

      // 3. Crear los inventarios (Si es variable, el padre inicia en 0 para evitar stock huérfano sin asignar)
      const stockInicialPadre = data.es_variable ? 0 : Number(data.stock_inicial || 0);

      const inventariosData = tiendas.map(t => ({
        IdTienda: t.IdTienda,
        id_producto: nuevoProducto.id_producto,
        stock: t.IdTienda === idTiendaActual ? stockInicialPadre : 0,
        stock_minimo: Number(data.stock_minimo || 5),
        id_ubicacion: t.IdTienda === idTiendaActual ? (data.id_ubicacion ? Number(data.id_ubicacion) : null) : null,
        precio_compra: data.precio_compra ? Number(data.precio_compra) : 0.00,
        precio_venta: Number(data.precio_venta),
        eliminado: false
      }));

      await tx.inventarioTiendas.createMany({
        data: inventariosData
      });

      // 4. Acumular en Kardex si el producto estándar tiene stock inicial
      if (!data.es_variable && stockInicialPadre > 0) {
        kardexBatch.push({
          IdTienda: idTiendaActual,
          id_producto: nuevoProducto.id_producto,
          id_usuario: userId,
          fecha_movimiento: new Date(),
          tipo_movimiento: "ENTRADA INICIAL",
          cantidad: stockInicialPadre,
          stock_restante_despues: stockInicialPadre,
          referencia: "Stock inicial al registrar producto"
        });
      }

      // 5. Crear Variantes si es producto variable
      if (data.es_variable && Array.isArray(data.variantes) && data.variantes.length > 0) {
        for (const vari of data.variantes) {
          const rawBarcode = vari.codigo_barras?.trim() || null;
          const pCompra = (vari.precio_compra !== undefined && vari.precio_compra !== '') ? Number(vari.precio_compra) : (data.precio_compra ? Number(data.precio_compra) : 0);
          const pVenta = (vari.precio_venta !== undefined && vari.precio_venta !== '') ? Number(vari.precio_venta) : Number(data.precio_venta);
          const pTecnico = (vari.precio_tecnico !== undefined && vari.precio_tecnico !== '') ? Number(vari.precio_tecnico) : (data.precio_tecnico ? Number(data.precio_tecnico) : 0);

          const tempVarBarcode = rawBarcode || `TEMP_VAR_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

          const nuevaVariante = await tx.productoVariantes.create({
            data: {
              id_producto: nuevoProducto.id_producto,
              codigo_barras: tempVarBarcode,
              nombre_variante: vari.nombre_variante.toUpperCase().trim(),
              precio_compra: pCompra,
              precio_venta: pVenta,
              precio_tecnico: pTecnico,
              eliminado: false
            }
          });

          // Asignar VAR{id} si no se ingresó código manual
          if (!rawBarcode) {
            await tx.productoVariantes.update({
              where: { id_variante: nuevaVariante.id_variante },
              data: { codigo_barras: `VAR${nuevaVariante.id_variante}` }
            });
          }

          const stockInicialVar = Number(vari.stock_inicial || vari.stock || 0);

          // Acumular inventario de esta variante para todas las tiendas
          for (const t of tiendas) {
            invVarBatch.push({
              id_variante: nuevaVariante.id_variante,
              IdTienda: t.IdTienda,
              stock: t.IdTienda === idTiendaActual ? stockInicialVar : 0,
              precio_compra: pCompra,
              precio_venta: pVenta,
              precio_tecnico: pTecnico
            });
          }

          // Acumular movimiento en Kardex si la variante tiene stock inicial
          if (stockInicialVar > 0) {
            kardexBatch.push({
              IdTienda: idTiendaActual,
              id_producto: nuevoProducto.id_producto,
              id_variante: nuevaVariante.id_variante,
              id_usuario: userId,
              fecha_movimiento: new Date(),
              tipo_movimiento: "ENTRADA INICIAL",
              cantidad: stockInicialVar,
              stock_restante_despues: stockInicialVar,
              referencia: `Stock inicial al registrar variante "${nuevaVariante.nombre_variante}"`
            });
          }
        }
      }

      // 6. Inserciones masivas agrupadas de InventarioVariantes y Kardex
      await insertInvVariantesBatch(tx, invVarBatch);
      await insertKardexBatch(tx, kardexBatch);

      return { success: true };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error creating producto:", error);
    return { success: false, error: "Fallo al crear el producto global: " + (error?.message || String(error)) };
  }
}

// Obtener historial del Kardex para un producto en una tienda
export async function getKardexHistory(idProducto: number, idTienda: number | string, idVariante?: number) {
  try {
    const storeId = Number(idTienda);
    const history = await prisma.kardex.findMany({
      where: { 
        id_producto: idProducto,
        IdTienda: storeId,
        ...(idVariante ? { id_variante: idVariante } : {})
      },
      include: {
        Usuario: {
          select: { usuario: true }
        },
        Variante: {
          select: { id_variante: true, nombre_variante: true, codigo_barras: true }
        }
      },
      orderBy: [
        { fecha_movimiento: 'desc' },
        { id_kardex: 'desc' }
      ]
    });

    const formatted = history.map(k => ({
      id: k.id_kardex,
      fecha: k.fecha_movimiento,
      tipo: k.tipo_movimiento,
      cantidad: k.cantidad,
      stockRestante: k.stock_restante_despues,
      observacion: k.referencia || '',
      usuario: k.Usuario?.usuario || 'Desconocido',
      id_variante: k.id_variante,
      nombre_variante: k.Variante?.nombre_variante || null,
      codigo_variante: k.Variante?.codigo_barras || null,
      es_variante: !!k.id_variante
    }));

    return { success: true, data: formatted };
  } catch (error: any) {
    console.error("Error fetching kardex:", error);
    return { success: false, error: "No se pudo cargar el Kardex" };
  }
}

import bcrypt from 'bcryptjs';

// Registrar un movimiento en el Kardex validando la contraseña
export async function registrarMovimientoKardex(
  idProducto: number, 
  idTienda: number | string, 
  tipo: 'Entrada' | 'Salida', 
  cantidad: number, 
  descripcion: string, 
  passwordFirma: string,
  idVariante?: number
): Promise<{ success: boolean; nuevoStock?: number; error?: string }> {
  try {
    const storeId = Number(idTienda);
    
    // 1. Buscar al usuario por la contraseña
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });
    
    let usuarioFirmante = null;
    for (const u of todosLosUsuarios) {
      if (u.password_hash && bcrypt.compareSync(passwordFirma, u.password_hash)) {
        usuarioFirmante = u;
        break;
      }
    }

    if (!usuarioFirmante) {
      return { success: false, error: "Contraseña incorrecta. Autorización denegada." };
    }

    await createSession(
      usuarioFirmante.id_usuario,
      usuarioFirmante.usuario,
      usuarioFirmante.rol || "Tecnico"
    ).catch(() => {});

    // 2. Transacción interactiva atómica para evitar condiciones de carrera (Race Conditions)
    return await prisma.$transaction(async (tx) => {
      let stockActual = 0;
      let varCatalogo: any = null;
      let prodCatalogo: any = null;

      if (idVariante) {
        const [invVar, varInfo] = await Promise.all([
          tx.inventarioVariantes.findFirst({
            where: { IdTienda: storeId, id_variante: idVariante }
          }),
          tx.productoVariantes.findUnique({
            where: { id_variante: idVariante },
            select: { id_variante: true, precio_compra: true, precio_venta: true, precio_tecnico: true }
          })
        ]);

        if (!varInfo) {
          throw new Error("Variante no encontrada en el catálogo.");
        }
        if (!invVar && tipo === 'Salida') {
          throw new Error("No se puede registrar una salida: la variante no tiene inventario registrado (stock 0) en esta sucursal.");
        }

        varCatalogo = varInfo;
        stockActual = invVar ? invVar.stock : 0;
      } else {
        const [invProd, ultimoKardex, prodInfo] = await Promise.all([
          tx.inventarioTiendas.findFirst({
            where: { IdTienda: storeId, id_producto: idProducto }
          }),
          tx.kardex.findFirst({
            where: { IdTienda: storeId, id_producto: idProducto, id_variante: null },
            orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
          }),
          tx.productos.findUnique({
            where: { id_producto: idProducto },
            select: { id_producto: true, precio_compra: true, precio_venta: true }
          })
        ]);

        if (!prodInfo) {
          throw new Error("Producto no encontrado en el catálogo.");
        }
        if (!invProd && tipo === 'Salida') {
          throw new Error("No se puede registrar una salida: el producto no tiene inventario registrado (stock 0) en esta sucursal.");
        }

        prodCatalogo = prodInfo;
        stockActual = ultimoKardex ? ultimoKardex.stock_restante_despues : (invProd ? invProd.stock : 0);
      }

      if (tipo === 'Salida' && stockActual < cantidad) {
        throw new Error("La cantidad supera el stock disponible.");
      }

      const nuevoStock = tipo === 'Entrada' ? stockActual + cantidad : stockActual - cantidad;

      if (idVariante) {
        await tx.inventarioVariantes.upsert({
          where: { id_variante_IdTienda: { id_variante: idVariante, IdTienda: storeId } },
          create: {
            IdTienda: storeId,
            id_variante: idVariante,
            stock: nuevoStock,
            precio_compra: varCatalogo?.precio_compra ?? 0,
            precio_venta: varCatalogo?.precio_venta ?? 0,
            precio_tecnico: varCatalogo?.precio_tecnico ?? 0
          },
          update: { stock: nuevoStock }
        });
      } else {
        await tx.inventarioTiendas.upsert({
          where: { IdTienda_id_producto: { IdTienda: storeId, id_producto: idProducto } },
          create: {
            IdTienda: storeId,
            id_producto: idProducto,
            stock: nuevoStock,
            stock_minimo: 5,
            precio_compra: prodCatalogo?.precio_compra ?? 0,
            precio_venta: prodCatalogo?.precio_venta ?? 0,
            eliminado: false
          },
          update: { stock: nuevoStock, eliminado: false }
        });
      }

      await tx.kardex.create({
        data: {
          IdTienda: storeId,
          id_producto: idProducto,
          id_variante: idVariante || null,
          id_usuario: usuarioFirmante.id_usuario,
          fecha_movimiento: new Date(),
          tipo_movimiento: tipo,
          cantidad: cantidad,
          stock_restante_despues: nuevoStock,
          referencia: descripcion ? `Movimiento Manual: ${descripcion}` : "Movimiento Manual"
        }
      });

      return { success: true, nuevoStock };
    });
  } catch (error: any) {
    console.error("Error al registrar Kardex:", error);
    return { success: false, error: error.message };
  }
}

// ==========================================
// RECALCULAR / SINCRONIZAR STOCK DESDE KARDEX
// ==========================================

export async function sincronizarStockConKardex(
  idProducto: number,
  idTienda: number | string,
  idVariante?: number
): Promise<{ success: boolean; nuevoStock?: number; stockAnterior?: number; error?: string; mensaje?: string }> {
  try {
    const storeId = Number(idTienda);
    if (!storeId || !idProducto) {
      return { success: false, error: "Datos de producto o tienda inválidos." };
    }

    return await prisma.$transaction(async (tx) => {
      if (idVariante) {
        // Sincronizar variante específica (creando fila local con upsert si faltaba en esta sucursal)
        const [invVar, ultimoKardex, varCatalogo] = await Promise.all([
          tx.inventarioVariantes.findFirst({
            where: { IdTienda: storeId, id_variante: idVariante }
          }),
          tx.kardex.findFirst({
            where: { IdTienda: storeId, id_variante: idVariante },
            orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
          }),
          tx.productoVariantes.findUnique({
            where: { id_variante: idVariante },
            select: { id_variante: true, precio_compra: true, precio_venta: true, precio_tecnico: true }
          })
        ]);

        if (!varCatalogo) {
          return { success: false, error: "La variante no existe en el catálogo global." };
        }
        if (!ultimoKardex) {
          return { success: false, error: "No existen registros en el Kardex para esta variante." };
        }

        const stockCorrecto = ultimoKardex.stock_restante_despues;
        const stockAnterior = invVar ? invVar.stock : 0;

        await tx.inventarioVariantes.upsert({
          where: { id_variante_IdTienda: { id_variante: idVariante, IdTienda: storeId } },
          create: {
            IdTienda: storeId,
            id_variante: idVariante,
            stock: stockCorrecto,
            precio_compra: varCatalogo.precio_compra ?? 0,
            precio_venta: varCatalogo.precio_venta ?? 0,
            precio_tecnico: varCatalogo.precio_tecnico ?? 0
          },
          update: { stock: stockCorrecto }
        });

        return {
          success: true,
          stockAnterior,
          nuevoStock: stockCorrecto,
          mensaje: !invVar
            ? `Inventario local creado y sincronizado con el Kardex (${stockCorrecto} unidades).`
            : `Variante sincronizada: Stock actualizado de ${stockAnterior} a ${stockCorrecto} según Kardex.`
        };
      }

      // Sincronizar producto base y sus variantes si existen
      const invProd = await tx.inventarioTiendas.findFirst({
        where: { IdTienda: storeId, id_producto: idProducto },
        include: {
          Producto: {
            include: {
              Variantes: { where: { OR: [{ eliminado: false }, { eliminado: null }] } }
            }
          }
        }
      });

      if (!invProd) {
        return { success: false, error: "El producto no existe en el inventario de esta tienda." };
      }

      const prod = invProd.Producto;
      let totalSincronizado = 0;
      let cambios = 0;

      // 1. Sincronizar stock base (id_variante: null)
      const ultimoKardexBase = await tx.kardex.findFirst({
        where: { IdTienda: storeId, id_producto: idProducto, id_variante: null },
        orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
      });

      let stockBaseNuevo = invProd.stock;
      if (ultimoKardexBase) {
        stockBaseNuevo = ultimoKardexBase.stock_restante_despues;
        if (stockBaseNuevo !== invProd.stock) {
          cambios++;
          await tx.inventarioTiendas.update({
            where: { IdInventario: invProd.IdInventario },
            data: { stock: stockBaseNuevo }
          });
        }
      }
      totalSincronizado += stockBaseNuevo;

      // 2. Si tiene variantes, sincronizar cada variante con su último registro de Kardex (creando fila local si faltaba)
      if (prod.es_variable && prod.Variantes && prod.Variantes.length > 0) {
        for (const v of prod.Variantes) {
          const [invVar, ultimoKardexVar] = await Promise.all([
            tx.inventarioVariantes.findFirst({
              where: { IdTienda: storeId, id_variante: v.id_variante }
            }),
            tx.kardex.findFirst({
              where: { IdTienda: storeId, id_variante: v.id_variante },
              orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
            })
          ]);

          if (ultimoKardexVar) {
            const stockVarNuevo = ultimoKardexVar.stock_restante_despues;
            if (!invVar || stockVarNuevo !== invVar.stock) {
              cambios++;
              await tx.inventarioVariantes.upsert({
                where: { id_variante_IdTienda: { id_variante: v.id_variante, IdTienda: storeId } },
                create: {
                  IdTienda: storeId,
                  id_variante: v.id_variante,
                  stock: stockVarNuevo,
                  precio_compra: v.precio_compra ?? 0,
                  precio_venta: v.precio_venta ?? 0,
                  precio_tecnico: v.precio_tecnico ?? 0
                },
                update: { stock: stockVarNuevo }
              });
            }
            totalSincronizado += stockVarNuevo;
          } else if (invVar) {
            totalSincronizado += invVar.stock;
          }
        }
      }

      const stockFinalReportado = prod.es_variable ? totalSincronizado : stockBaseNuevo;

      return {
        success: true,
        stockAnterior: invProd.stock,
        nuevoStock: stockFinalReportado,
        mensaje: cambios > 0 
          ? `Stock sincronizado: Se corrigieron ${cambios} valor(es) desfasados. Stock real según Kardex: ${stockFinalReportado} unidades.`
          : `El stock ya se encuentra perfectamente sincronizado con el Kardex (${stockFinalReportado} unidades).`
      };
    });
  } catch (error: any) {
    console.error("Error en sincronizarStockConKardex:", error);
    return { success: false, error: "Error al sincronizar stock: " + (error?.message || String(error)) };
  }
}

// ==========================================
// KARDEX PANTALLAS KNIJICO
// ==========================================

export async function getKardexKnijicoHistory(idPantalla: number, idTienda: number | string) {
  try {
    const storeId = Number(idTienda);
    const legacyProductId = 70000 + Number(idPantalla);
    const history = await prisma.kardex.findMany({
      where: { 
        IdTienda: storeId,
        OR: [
          { id_pantalla: idPantalla },
          { id_producto: legacyProductId }
        ]
      },
      include: {
        Usuario: {
          select: { usuario: true }
        }
      },
      orderBy: [
        { fecha_movimiento: 'desc' },
        { id_kardex: 'desc' }
      ]
    });

    const parsed = history.map(h => ({
      id: h.id_kardex,
      fecha: h.fecha_movimiento,
      tipo: h.tipo_movimiento,
      cantidad: Math.abs(h.cantidad),
      stockRestante: h.stock_restante_despues,
      observacion: h.referencia,
      usuario: h.Usuario?.usuario || 'Sistema'
    }));

    return { success: true, data: parsed };
  } catch (error) {
    console.error("Error fetching kardex knijico:", error);
    return { success: false, data: [] };
  }
}

export async function registrarMovimientoKardexKnijico(
  idPantalla: number,
  idTienda: number | string,
  tipo: 'Entrada' | 'Salida',
  cantidad: number,
  descripcion: string,
  pin: string
): Promise<{ success: boolean; nuevoStock?: number; error?: string }> {
  try {
    const idPantallaNum = Number(idPantalla);
    const storeId = Number(idTienda);
    const cantidadNum = Number(cantidad);
    const descripcionLimpia = (descripcion || "").trim();
    const cleanPin = (pin || "").trim();

    if (!Number.isInteger(idPantallaNum) || idPantallaNum <= 0) {
      return { success: false, error: `ID de ítem Knijico inválido (${idPantalla}).` };
    }
    if (!Number.isInteger(storeId) || storeId <= 0) {
      return { success: false, error: `Sucursal (IdTienda) inválida o no seleccionada (${idTienda}).` };
    }
    if (tipo !== 'Entrada' && tipo !== 'Salida') {
      return { success: false, error: `Tipo de movimiento inválido: "${tipo}". Debe ser "Entrada" o "Salida".` };
    }
    if (!Number.isInteger(cantidadNum) || cantidadNum <= 0) {
      return { success: false, error: `Cantidad inválida (${cantidad}). Debe ser un entero mayor a 0.` };
    }
    if (!descripcionLimpia) {
      return { success: false, error: "Debe ingresar una observación o referencia para el movimiento." };
    }
    if (!cleanPin) {
      return { success: false, error: "PIN o contraseña de autorización requerido." };
    }

    // 1. Buscar al usuario firmante primero por PIN directo (activo) y luego fallback por password_hash (bcrypt)
    let usuarioFirmante = await prisma.usuarios.findFirst({
      where: {
        pin: cleanPin,
        estado: 'Activo'
      }
    });

    if (!usuarioFirmante) {
      const todosLosUsuarios = await prisma.usuarios.findMany({
        where: {
          password_hash: { not: '' },
          estado: 'Activo'
        }
      });

      for (const u of todosLosUsuarios) {
        if (u.password_hash && bcrypt.compareSync(cleanPin, u.password_hash)) {
          usuarioFirmante = u;
          break;
        }
      }
    }

    if (!usuarioFirmante) {
      return { success: false, error: "PIN o contraseña incorrectos, o el usuario no está activo." };
    }

    await createSession(
      usuarioFirmante.id_usuario,
      usuarioFirmante.usuario,
      usuarioFirmante.rol || "Tecnico"
    ).catch(() => {});

    // 2. Transacción interactiva atómica
    return await prisma.$transaction(async (tx) => {
      const [tiendaExiste, pantallaExiste] = await Promise.all([
        tx.tiendas.findUnique({
          where: { IdTienda: storeId },
          select: { IdTienda: true, Nombre: true }
        }),
        tx.pantallas_Knijico.findUnique({
          where: { id_pantalla: idPantallaNum },
          select: { id_pantalla: true, modelo_equipo: true }
        })
      ]);

      if (!tiendaExiste) {
        return { success: false, error: `La sucursal con ID ${storeId} no existe en la base de datos.` };
      }
      if (!pantallaExiste) {
        return { success: false, error: `El ítem Knijico con ID ${idPantallaNum} no existe en el catálogo.` };
      }

      const invActual = await tx.inventario_Knijico.findUnique({
        where: { IdTienda_id_pantalla: { IdTienda: storeId, id_pantalla: idPantallaNum } }
      });

      const legacyProductId = 70000 + idPantallaNum;
      const ultimoKardex = await tx.kardex.findFirst({
        where: {
          IdTienda: storeId,
          OR: [
            { id_pantalla: idPantallaNum },
            { id_producto: legacyProductId }
          ]
        },
        orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
      });

      // Si no existe fila local en Inventario_Knijico para esta sucursal:
      // - En Salida: bloquear con mensaje específico (stock 0)
      // - En Entrada: tomar stock_anterior = 0 (o último Kardex si existiera) y crear automáticamente con upsert
      if (!invActual && tipo === 'Salida') {
        return {
          success: false,
          error: `No se puede registrar una salida: "${pantallaExiste.modelo_equipo}" (ID ${idPantallaNum}) no tiene inventario registrado (stock 0) en ${tiendaExiste.Nombre}.`
        };
      }

      const stockAnterior = invActual
        ? (ultimoKardex ? ultimoKardex.stock_restante_despues : invActual.stock)
        : (ultimoKardex ? ultimoKardex.stock_restante_despues : 0);

      let nuevoStock = stockAnterior;
      if (tipo === 'Entrada') {
        nuevoStock += cantidadNum;
      } else {
        if (stockAnterior < cantidadNum) {
          return {
            success: false,
            error: `Stock insuficiente para realizar la salida. Disponible en ${tiendaExiste.Nombre}: ${stockAnterior}, solicitado: ${cantidadNum}.`
          };
        }
        nuevoStock -= cantidadNum;
      }

      await tx.inventario_Knijico.upsert({
        where: { IdTienda_id_pantalla: { IdTienda: storeId, id_pantalla: idPantallaNum } },
        create: {
          IdTienda: storeId,
          id_pantalla: idPantallaNum,
          stock: nuevoStock,
          numero_caja: 1
        },
        update: {
          stock: nuevoStock
        }
      });

      await tx.kardex.create({
        data: {
          IdTienda: storeId,
          id_pantalla: idPantallaNum,
          id_usuario: usuarioFirmante.id_usuario,
          fecha_movimiento: new Date(),
          tipo_movimiento: tipo,
          cantidad: cantidadNum,
          stock_restante_despues: nuevoStock,
          referencia: descripcionLimpia.slice(0, 255)
        }
      });

      return { success: true, nuevoStock };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error registrando kardex knijico:", error);
    const prismaCode = error?.code ? ` [Prisma ${error.code}]` : "";
    const prismaMeta = error?.meta ? ` | Meta: ${JSON.stringify(error.meta)}` : "";
    const rawMessage = error?.message
      ? String(error.message).replace(/\s+/g, " ").trim()
      : String(error);
    return {
      success: false,
      error: `Error al registrar movimiento${prismaCode}: ${rawMessage}${prismaMeta}`
    };
  }
}

export async function sincronizarStockKnijicoConKardex(
  idPantalla: number,
  idTienda: number | string
): Promise<{ success: boolean; nuevoStock?: number; stockAnterior?: number; error?: string; mensaje?: string }> {
  try {
    const storeId = Number(idTienda);
    if (!storeId || !idPantalla) {
      return { success: false, error: "Datos de pantalla o tienda inválidos." };
    }

    return await prisma.$transaction(async (tx) => {
      const invActual = await tx.inventario_Knijico.findUnique({
        where: { IdTienda_id_pantalla: { IdTienda: storeId, id_pantalla: idPantalla } }
      });

      if (!invActual) {
        return { success: false, error: "Inventario de pantalla no encontrado en esta tienda." };
      }

      const legacyProductId = 70000 + Number(idPantalla);
      const ultimoKardex = await tx.kardex.findFirst({
        where: {
          IdTienda: storeId,
          OR: [
            { id_pantalla: idPantalla },
            { id_producto: legacyProductId }
          ]
        },
        orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
      });

      if (!ultimoKardex) {
        return { success: false, error: "No existen registros en el Kardex para esta pantalla." };
      }

      const stockCorrecto = ultimoKardex.stock_restante_despues;
      const stockAnterior = invActual.stock;

      await tx.inventario_Knijico.update({
        where: { id_inventario: invActual.id_inventario },
        data: { stock: stockCorrecto }
      });

      return {
        success: true,
        stockAnterior,
        nuevoStock: stockCorrecto,
        mensaje: stockAnterior !== stockCorrecto
          ? `Stock sincronizado: Actualizado de ${stockAnterior} a ${stockCorrecto} unidades según Kardex.`
          : `El stock ya está sincronizado con el Kardex (${stockCorrecto} unidades).`
      };
    });
  } catch (error: any) {
    console.error("Error sincronizarStockKnijicoConKardex:", error);
    return { success: false, error: "Error al sincronizar: " + (error?.message || String(error)) };
  }
}

// ==========================================
// MDULO PANTALLAS KNIJICO (MAYORISTA)
// ==========================================

export async function getLotesKnijico(idTienda?: number | string) {
  try {
    const storeId = idTienda ? Number(idTienda) : undefined;
    const lotes = await prisma.lotes_Knijico.findMany({
      where: storeId
        ? {
            OR: [
              { IdTienda: storeId },
              { IdTienda: null }
            ]
          }
        : undefined,
      orderBy: { id_lote: "desc" }
    });
    return { success: true, data: lotes };
  } catch (error) {
    return { success: false, data: [] };
  }
}

export async function crearLoteKnijico(nombre: string, idTienda?: number | string) {
  try {
    const nombreLote = nombre.toUpperCase().startsWith("LOTE") ? nombre.toUpperCase() : `LOTE ${nombre.trim()}`;
    const nuevo = await prisma.lotes_Knijico.create({
      data: {
        nombre_lote: nombreLote,
        IdTienda: idTienda ? Number(idTienda) : null,
        estado: "Activo"
      }
    });
    return { success: true, data: nuevo };
  } catch (error: any) {
    return { success: false, error: "Error al crear lote" };
  }
}

export async function editarLoteKnijico(idLote: number, nombre: string, estado: string) {
  try {
    const nombreLote = nombre.toUpperCase().startsWith("LOTE") ? nombre.toUpperCase() : `LOTE ${nombre.trim()}`;
    const editado = await prisma.lotes_Knijico.update({
      where: { id_lote: idLote },
      data: { nombre_lote: nombreLote, estado }
    });
    return { success: true, data: editado };
  } catch (error) {
    return { success: false, error: "Error al editar lote" };
  }
}

export async function getPantallasKnijico(idTienda: number | string) {
  try {
    const storeId = Number(idTienda);
      // Fetch all screens (global catalog) con su Modelo Maestro (Padre)
      const pantallas = await prisma.pantallas_Knijico.findMany({
        include: { 
          Lote: true,
          ModeloBase: true,
          Inventarios: {
            where: { IdTienda: storeId }
          }
        },
      orderBy: { id_pantalla: "desc" }
    });
    
    // Map data so the frontend receives the expected format
    const mappedData = pantallas.map(p => {
      const inv = p.Inventarios[0]; // will be undefined if store doesn't have inventory record yet
      return {
        ...p,
        precio_compra: Number(p.precio_compra || 0),
        precio_cliente: Number(p.precio_cliente || 0),
        precio_tecnico: Number(p.precio_tecnico || 0),
        stock: inv ? inv.stock : 0,
        numero_caja: inv ? inv.numero_caja : 1,
        id_inventario: inv ? inv.id_inventario : null,
        id_modelo_base: p.id_modelo_base,
        modelo_base_nombre: p.ModeloBase?.nombre_oficial || null,
        modelo_base_marca: p.ModeloBase?.marca || null,
        modelo_base_calidad: p.ModeloBase?.calidad || null,
        isGhost: false
      };
    });

    const [config, tienda] = await Promise.all([
      prisma.configuracion_Empresa.findFirst(),
      prisma.tiendas.findUnique({ where: { IdTienda: storeId }, select: { nombre_etiqueta: true, Nombre: true } })
    ]);
    const nombreEtiqueta = config?.nombre_etiqueta || tienda?.nombre_etiqueta || null;
    const logoFallback = config?.logo_base64 || null;

    return { success: true, data: mappedData, nombreEtiqueta, logoFallback };
  } catch (error) {
    console.error("Error getPantallasKnijico:", error);
    return { success: false, error: "Error al cargar pantallas" };
  }
}

export async function createPantallaKnijico(data: any) {
  try {
    const userId = await resolveSessionUserId(data?.id_usuario);

    // Si no se proporcionó id_modelo_base explícito, resolver o auto-crear padre
    let idModeloBase = data.id_modelo_base ? Number(data.id_modelo_base) : null;
    if (!idModeloBase && data.modelo_equipo) {
      const resPadre = await resolverOAsignarPadreKnijico(data.modelo_equipo);
      if (resPadre.success && resPadre.padre) {
        idModeloBase = resPadre.padre.id_modelo_base;
      }
    }

    return await prisma.$transaction(async (tx) => {
      // Create catalog entry
      const nueva = await tx.pantallas_Knijico.create({
        data: {
          id_lote: Number(data.id_lote),
          modelo_equipo: data.modelo_equipo.toUpperCase().trim(),
          precio_compra: Number(data.precio_compra),
          precio_cliente: Number(data.precio_cliente),
          precio_tecnico: Number(data.precio_tecnico),
          codigo_barras: data.codigo_barras || "TEMP",
          id_modelo_base: idModeloBase
        }
      });

      if (!data.codigo_barras) {
        await tx.pantallas_Knijico.update({
          where: { id_pantalla: nueva.id_pantalla },
          data: { codigo_barras: `7${String(nueva.id_pantalla).padStart(12, "0")}` }
        });
      }

      // Create inventory for the creating store
      if (data.IdTienda) {
        const initialStock = Number(data.stock || 0);
        await tx.inventario_Knijico.create({
          data: {
            IdTienda: Number(data.IdTienda),
            id_pantalla: nueva.id_pantalla,
            stock: initialStock,
            numero_caja: Number(data.numero_caja || 1)
          }
        });

        if (initialStock > 0) {
          await tx.kardex.create({
            data: {
              IdTienda: Number(data.IdTienda),
              id_pantalla: nueva.id_pantalla,
              id_usuario: userId,
              fecha_movimiento: new Date(),
              tipo_movimiento: "ENTRADA INICIAL",
              cantidad: initialStock,
              stock_restante_despues: initialStock,
              referencia: `Stock inicial al registrar pantalla "${nueva.modelo_equipo}"`
            }
          });
        }
      }

      return { success: true, data: nueva };
    });
  } catch (error: any) {
    console.error("Error createPantallaKnijico:", error);
    return { success: false, error: error?.message || "Error al crear pantalla" };
  }
}

export async function updatePantallaKnijico(id_pantalla: number, data: any) {
  try {
    let idModeloBase = data.id_modelo_base !== undefined ? (data.id_modelo_base ? Number(data.id_modelo_base) : null) : undefined;
    if (idModeloBase === undefined && data.modelo_equipo) {
      const resPadre = await resolverOAsignarPadreKnijico(data.modelo_equipo);
      if (resPadre.success && resPadre.padre) {
        idModeloBase = resPadre.padre.id_modelo_base;
      }
    }

    return await prisma.$transaction(async (tx) => {
      const editada = await tx.pantallas_Knijico.update({
        where: { id_pantalla },
        data: {
          id_lote: Number(data.id_lote),
          modelo_equipo: data.modelo_equipo.toUpperCase().trim(),
          precio_compra: Number(data.precio_compra),
          precio_cliente: Number(data.precio_cliente),
          precio_tecnico: Number(data.precio_tecnico),
          codigo_barras: data.codigo_barras || null,
          ...(idModeloBase !== undefined ? { id_modelo_base: idModeloBase } : {}),
          ...(data.eliminado !== undefined ? { eliminado: data.eliminado } : {})
        }
      });

      // Actualizar únicamente ubicación de caja (el stock de una pantalla existente solo se modifica vía Compras, Ventas o Kardex)
      if (data.IdTienda) {
        const storeId = Number(data.IdTienda);
        const inv = await tx.inventario_Knijico.findUnique({
          where: { IdTienda_id_pantalla: { IdTienda: storeId, id_pantalla } }
        });

        if (inv) {
          await tx.inventario_Knijico.update({
            where: { id_inventario: inv.id_inventario },
            data: {
              numero_caja: Number(data.numero_caja || 1)
            }
          });
        } else {
          await tx.inventario_Knijico.create({
            data: {
              IdTienda: storeId,
              id_pantalla,
              stock: 0,
              numero_caja: Number(data.numero_caja || 1)
            }
          });
        }
      }

      return { success: true, data: editada };
    });
  } catch (error: any) {
    console.error("Error updatePantallaKnijico:", error);
    return { success: false, error: "Error al actualizar pantalla" };
  }
}

export async function updateStockPantalla(id_pantalla: number, newStock: number, storeId: number): Promise<{ success: boolean; error?: string }> {
  try {
    if (newStock < 0) return { success: false, error: "El stock no puede ser negativo" };
    
    const userId = await resolveSessionUserId();

    return await prisma.$transaction(async (tx) => {
      const inv = await tx.inventario_Knijico.findUnique({
        where: { IdTienda_id_pantalla: { IdTienda: storeId, id_pantalla } }
      });

      const oldStock = inv?.stock ?? 0;
      const diff = newStock - oldStock;
      if (diff === 0) return { success: true };

      if (inv) {
        await tx.inventario_Knijico.update({
          where: { id_inventario: inv.id_inventario },
          data: { stock: newStock }
        });
      } else {
        await tx.inventario_Knijico.create({
          data: {
            IdTienda: storeId,
            id_pantalla: id_pantalla,
            stock: newStock,
            numero_caja: 1
          }
        });
      }

      await tx.kardex.create({
        data: {
          IdTienda: storeId,
          id_pantalla: id_pantalla,
          id_usuario: userId,
          fecha_movimiento: new Date(),
          tipo_movimiento: diff > 0 ? "ENTRADA AJUSTE" : "SALIDA AJUSTE",
          cantidad: Math.abs(diff),
          stock_restante_despues: newStock,
          referencia: `Ajuste rápido pantalla Knijico (${oldStock} -> ${newStock})`
        }
      });
      
      return { success: true };
    });
  } catch (error: any) {
    console.error("Error updateStockPantalla:", error);
    return { success: false, error: "Fallo al actualizar el stock: " + (error?.message || String(error)) };
  }
}

export async function eliminarProducto(
  id_producto: number,
  idTienda: number,
  id_usuario?: number
): Promise<{ success: boolean; error?: string }> {
  try {
    const effectiveUserId = await resolveSessionUserId(id_usuario);

    const producto = await prisma.productos.findUnique({
      where: { id_producto },
      include: {
        Variantes: true,
        InventarioTiendas: true
      }
    });

    if (!producto) {
      return { success: false, error: "Producto no encontrado." };
    }

    return await prisma.$transaction(async (tx) => {
      const storeId = Number(idTienda);
      const kardexBatch: any[] = [];

      // 1. Dar de baja stock en Kardex ÚNICAMENTE para la sucursal actual (aislamiento multi-tienda)
      const invsConStock = await tx.inventarioTiendas.findMany({
        where: { id_producto, IdTienda: storeId, stock: { gt: 0 } }
      });

      for (const inv of invsConStock) {
        kardexBatch.push({
          IdTienda: inv.IdTienda,
          id_producto: id_producto,
          id_variante: null,
          id_usuario: effectiveUserId,
          fecha_movimiento: new Date(),
          tipo_movimiento: "SALIDA POR ELIMINACIÓN DE PRODUCTO",
          cantidad: inv.stock,
          stock_restante_despues: 0,
          referencia: `Producto "${producto.nombre_producto}" enviado a la papelera`
        });
      }

      await tx.inventarioTiendas.updateMany({
        where: { id_producto, IdTienda: storeId },
        data: { eliminado: true, stock: 0 }
      });

      // 2. Si tiene variantes activas, dar de baja su stock en Kardex en una sola lectura y un solo updateMany
      if (producto.Variantes && producto.Variantes.length > 0) {
        const varIds = producto.Variantes.map(v => v.id_variante);
        const varNameMap = new Map(producto.Variantes.map(v => [v.id_variante, v.nombre_variante]));

        const invVarsConStock = await tx.inventarioVariantes.findMany({
          where: { id_variante: { in: varIds }, IdTienda: storeId, stock: { gt: 0 } }
        });

        for (const iv of invVarsConStock) {
          kardexBatch.push({
            IdTienda: iv.IdTienda,
            id_producto: id_producto,
            id_variante: iv.id_variante,
            id_usuario: effectiveUserId,
            fecha_movimiento: new Date(),
            tipo_movimiento: "SALIDA POR ELIMINACIÓN DE VARIANTE",
            cantidad: iv.stock,
            stock_restante_despues: 0,
            referencia: `Variante "${varNameMap.get(iv.id_variante) || iv.id_variante}" eliminada al borrar producto padre`
          });
        }

        await tx.inventarioVariantes.updateMany({
          where: { id_variante: { in: varIds }, IdTienda: storeId },
          data: { stock: 0 }
        });
      }

      await insertKardexBatch(tx, kardexBatch);

      // 3. Regla estricta de archivado global:
      // Solo archivar en Productos y ProductoVariantes si NINGUNA otra sucursal tiene el producto activo
      // (sin importar si su stock actual es 0 o es servicio) Y NINGUNA otra sucursal tiene stock > 0 en variantes.
      const varIdsAll = (producto.Variantes || []).map(v => v.id_variante);
      const [otrasTiendasActivas, otrasVariantesConStock] = await Promise.all([
        tx.inventarioTiendas.count({
          where: {
            id_producto,
            IdTienda: { not: storeId },
            OR: [{ eliminado: false }, { eliminado: null }]
          }
        }),
        varIdsAll.length > 0
          ? tx.inventarioVariantes.count({
              where: {
                id_variante: { in: varIdsAll },
                IdTienda: { not: storeId },
                stock: { gt: 0 }
              }
            })
          : Promise.resolve(0)
      ]);

      if (otrasTiendasActivas === 0 && otrasVariantesConStock === 0) {
        const rawBarcode = producto.codigo_barras?.trim() || null;
        const archiveBarcode = rawBarcode
          ? (rawBarcode.startsWith('DEL_') ? rawBarcode : `DEL_${id_producto}_${rawBarcode}`)
          : `DEL_${id_producto}`;

        await tx.productos.update({
          where: { id_producto },
          data: {
            eliminado: true,
            codigo_barras: archiveBarcode
          }
        });

        if (producto.Variantes && producto.Variantes.length > 0) {
          for (const v of producto.Variantes) {
            const rawVarCode = v.codigo_barras?.trim() || null;
            const archVarCode = rawVarCode
              ? (rawVarCode.startsWith('DEL_') ? rawVarCode : `DEL_${v.id_variante}_${rawVarCode}`)
              : `DEL_${v.id_variante}`;

            await tx.productoVariantes.update({
              where: { id_variante: v.id_variante },
              data: {
                eliminado: true,
                codigo_barras: archVarCode
              }
            });
          }
        }
      }

      return { success: true };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error eliminando producto:", error);
    return { success: false, error: "No se pudo eliminar el producto: " + (error?.message || String(error)) };
  }
}

export interface ItemEliminado {
  tipo: 'PRODUCTO' | 'VARIANTE';
  id: number;
  id_producto: number;
  id_variante?: number;
  nombre: string;
  nombre_padre?: string;
  padre_eliminado?: boolean;
  categoria: string;
  codigo_actual: string;
  codigo_original: string;
  precio_compra: number;
  precio_venta: number;
  es_variable?: boolean;
  es_fusionado: boolean;
  es_separado: boolean;
  variantes_count?: number;
  stock?: number;
}

export async function getEliminados(storeId: number | string): Promise<{ success: boolean; data?: ItemEliminado[]; error?: string }> {
  try {
    const sId = Number(storeId);

    // 1. Obtener productos con eliminado: true a nivel global o en la tienda
    const productosEliminados = await prisma.productos.findMany({
      where: {
        OR: [
          { eliminado: true },
          { InventarioTiendas: { some: { IdTienda: sId, eliminado: true } } }
        ]
      },
      include: {
        Categoria: true,
        InventarioTiendas: {
          where: { IdTienda: sId }
        },
        Variantes: true
      },
      orderBy: { id_producto: 'desc' }
    });

    // 2. Obtener variantes con eliminado: true
    const variantesEliminadas = await prisma.productoVariantes.findMany({
      where: {
        eliminado: true
      },
      include: {
        Producto: {
          include: {
            Categoria: true
          }
        },
        Inventarios: {
          where: { IdTienda: sId }
        }
      },
      orderBy: { id_variante: 'desc' }
    });

    const items: ItemEliminado[] = [];

    const extraerCodigoOriginal = (codigo: string | null | undefined): string => {
      if (!codigo) return '';
      return codigo.replace(/^(DEL|MERGED|SEP)_\d+_?/, '').trim();
    };

    // Procesar productos eliminados
    for (const p of productosEliminados) {
      const codActual = p.codigo_barras || '';
      const esFusionado = codActual.startsWith('MERGED_');
      const esSeparado = codActual.startsWith('SEP_');
      const codOriginal = extraerCodigoOriginal(codActual);
      const inv = p.InventarioTiendas[0];

      items.push({
        tipo: 'PRODUCTO',
        id: p.id_producto,
        id_producto: p.id_producto,
        nombre: p.nombre_producto,
        categoria: p.Categoria?.nombre_categoria || 'Sin Categoría',
        codigo_actual: codActual,
        codigo_original: codOriginal || (codActual.startsWith('DEL_') ? '' : codActual),
        precio_compra: Number(inv?.precio_compra ?? p.precio_compra ?? 0),
        precio_venta: Number(inv?.precio_venta ?? p.precio_venta ?? 0),
        es_variable: p.es_variable ?? false,
        es_fusionado: esFusionado,
        es_separado: esSeparado,
        variantes_count: p.Variantes?.length || 0,
        stock: inv?.stock || 0
      });
    }

    // Procesar variantes eliminadas
    for (const v of variantesEliminadas) {
      const codActual = v.codigo_barras || '';
      const esFusionado = codActual.startsWith('MERGED_');
      const esSeparado = codActual.startsWith('SEP_');
      const codOriginal = extraerCodigoOriginal(codActual);
      const inv = v.Inventarios[0];

      items.push({
        tipo: 'VARIANTE',
        id: v.id_variante,
        id_producto: v.id_producto,
        id_variante: v.id_variante,
        nombre: v.nombre_variante,
        nombre_padre: v.Producto?.nombre_producto || 'Producto Padre',
        padre_eliminado: !!v.Producto?.eliminado,
        categoria: v.Producto?.Categoria?.nombre_categoria || 'Sin Categoría',
        codigo_actual: codActual,
        codigo_original: codOriginal || (codActual.startsWith('DEL_') ? '' : codActual),
        precio_compra: Number(inv?.precio_compra ?? v.precio_compra ?? 0),
        precio_venta: Number(inv?.precio_venta ?? v.precio_venta ?? 0),
        es_fusionado: esFusionado,
        es_separado: esSeparado,
        stock: inv?.stock || 0
      });
    }

    return { success: true, data: items };
  } catch (error: any) {
    console.error("Error obteniendo eliminados:", error);
    return { success: false, error: "Error al consultar la papelera: " + (error?.message || String(error)) };
  }
}

export async function restaurarProducto(
  idProducto: number,
  storeId: number | string,
  idUsuario?: number
): Promise<{ success: boolean; error?: string; warning?: string; codigo_asignado?: string }> {
  try {
    const effectiveUserId = await resolveSessionUserId(idUsuario);
    const sId = Number(storeId);
    const producto = await prisma.productos.findUnique({
      where: { id_producto: idProducto },
      include: {
        Variantes: true,
        InventarioTiendas: { where: { IdTienda: sId } }
      }
    });

    if (!producto) {
      return { success: false, error: "Producto no encontrado." };
    }

    const tiendas = await prisma.tiendas.findMany({ where: { Estado: 'Activo' } });

    return await prisma.$transaction(async (tx) => {
      const rawBarcode = producto.codigo_barras || '';
      let barcodeCandidate = rawBarcode.replace(/^(DEL|MERGED|SEP)_\d+_?/, '').trim();
      let barcodeWarning: string | undefined = undefined;
      let finalBarcode = '';

      if (barcodeCandidate !== '') {
        const prodOcupado = await tx.productos.findFirst({
          where: {
            codigo_barras: barcodeCandidate,
            id_producto: { not: idProducto },
            OR: [{ eliminado: false }, { eliminado: null }]
          }
        });

        const varOcupada = await tx.productoVariantes.findFirst({
          where: {
            codigo_barras: barcodeCandidate,
            OR: [{ eliminado: false }, { eliminado: null }]
          }
        });

        if (prodOcupado || varOcupada) {
          finalBarcode = `PRD${idProducto}`;
          barcodeWarning = `El código original "${barcodeCandidate}" ya está en uso por otro producto o variante activa. Se le asignó el código estándar "${finalBarcode}".`;
        } else {
          finalBarcode = barcodeCandidate;
        }
      } else {
        finalBarcode = `PRD${idProducto}`;
      }

      // 2. Reactivar en tabla Productos
      await tx.productos.update({
        where: { id_producto: idProducto },
        data: {
          eliminado: false,
          codigo_barras: finalBarcode
        }
      });

      // 3. Reactivar en InventarioTiendas ÚNICAMENTE en la sucursal activa (aislamiento multitienda)
      const ultimoKardexLocal = await tx.kardex.findFirst({
        where: { IdTienda: sId, id_producto: idProducto, id_variante: null },
        orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
      });
      const stockLocalSegunKardex = ultimoKardexLocal ? ultimoKardexLocal.stock_restante_despues : 0;

      const invLocal = await tx.inventarioTiendas.upsert({
        where: { IdTienda_id_producto: { IdTienda: sId, id_producto: idProducto } },
        update: { eliminado: false, stock: stockLocalSegunKardex },
        create: {
          IdTienda: sId,
          id_producto: idProducto,
          stock: stockLocalSegunKardex,
          stock_minimo: 5,
          precio_compra: producto.precio_compra,
          precio_venta: producto.precio_venta,
          eliminado: false
        }
      });

      const currentStock = invLocal?.stock || 0;

      // 4. Registrar en Kardex de restauración
      await tx.kardex.create({
        data: {
          IdTienda: sId,
          id_producto: idProducto,
          id_variante: null,
          id_usuario: effectiveUserId,
          fecha_movimiento: new Date(),
          tipo_movimiento: "RESTAURACIÓN DE PRODUCTO",
          cantidad: 0,
          stock_restante_despues: currentStock,
          referencia: `Producto "${producto.nombre_producto}" restaurado desde papelera (Stock sincronizado con Kardex: ${currentStock})`
        }
      });

      // 5. Si el producto era variable, restaurar sus variantes eliminadas asegurando inventario local en sId
      if (producto.es_variable) {
        const variantesEliminadas = await tx.productoVariantes.findMany({
          where: { id_producto: idProducto, eliminado: true },
          include: { Inventarios: true }
        });

        for (const v of variantesEliminadas) {
          const rawVarCode = v.codigo_barras || '';
          let varCandidate = rawVarCode.replace(/^(DEL|MERGED|SEP)_\d+_?/, '').trim();
          let finalVarCode = '';

          if (varCandidate !== '') {
            const pOcupado = await tx.productos.findFirst({
              where: {
                codigo_barras: varCandidate,
                OR: [{ eliminado: false }, { eliminado: null }]
              }
            });
            const vOcupada = await tx.productoVariantes.findFirst({
              where: {
                codigo_barras: varCandidate,
                id_variante: { not: v.id_variante },
                OR: [{ eliminado: false }, { eliminado: null }]
              }
            });
            if (pOcupado || vOcupada) {
              finalVarCode = `VAR${v.id_variante}`;
            } else {
              finalVarCode = varCandidate;
            }
          } else {
            finalVarCode = `VAR${v.id_variante}`;
          }

          await tx.productoVariantes.update({
            where: { id_variante: v.id_variante },
            data: {
              eliminado: false,
              codigo_barras: finalVarCode
            }
          });

          const ultimoKardexVar = await tx.kardex.findFirst({
            where: { IdTienda: sId, id_variante: v.id_variante },
            orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
          });
          const stockVarSegunKardex = ultimoKardexVar ? ultimoKardexVar.stock_restante_despues : 0;

          await tx.inventarioVariantes.upsert({
            where: { id_variante_IdTienda: { id_variante: v.id_variante, IdTienda: sId } },
            update: { stock: stockVarSegunKardex },
            create: {
              id_variante: v.id_variante,
              IdTienda: sId,
              stock: stockVarSegunKardex,
              precio_compra: v.precio_compra,
              precio_venta: v.precio_venta,
              precio_tecnico: v.precio_tecnico
            }
          });

          // Solo crear fila faltante (stock 0) en otras tiendas sin sobrescribir existencias existentes
          const existentesOtras = new Set((v.Inventarios || []).map(iv => iv.IdTienda));
          const faltantesOtras = tiendas
            .filter(t => t.IdTienda !== sId && !existentesOtras.has(t.IdTienda))
            .map(t => ({
              id_variante: v.id_variante,
              IdTienda: t.IdTienda,
              stock: 0,
              precio_compra: v.precio_compra,
              precio_venta: v.precio_venta,
              precio_tecnico: v.precio_tecnico
            }));
          if (faltantesOtras.length > 0) {
            await insertInvVariantesBatch(tx, faltantesOtras);
          }
        }
      }

      return {
        success: true,
        warning: barcodeWarning,
        codigo_asignado: finalBarcode
      };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error restaurando producto:", error);
    return { success: false, error: "Error al restaurar el producto: " + (error?.message || String(error)) };
  }
}

export async function restaurarVariante(
  idVariante: number,
  storeId: number | string,
  idUsuario?: number
): Promise<{ success: boolean; error?: string; warning?: string; codigo_asignado?: string }> {
  try {
    const effectiveUserId = await resolveSessionUserId(idUsuario);
    const sId = Number(storeId);
    const variante = await prisma.productoVariantes.findUnique({
      where: { id_variante: idVariante },
      include: {
        Producto: true,
        Inventarios: { where: { IdTienda: sId } }
      }
    });

    if (!variante) {
      return { success: false, error: "Variante no encontrada." };
    }

    return await prisma.$transaction(async (tx) => {
      // 1. Limpieza de código de barras
      const rawBarcode = variante.codigo_barras || '';
      let barcodeCandidate = rawBarcode.replace(/^(DEL|MERGED|SEP)_\d+_?/, '').trim();
      let varWarning: string | undefined = undefined;
      let finalBarcode = '';

      if (barcodeCandidate !== '') {
        const prodOcupado = await tx.productos.findFirst({
          where: {
            codigo_barras: barcodeCandidate,
            OR: [{ eliminado: false }, { eliminado: null }]
          }
        });
        const varOcupada = await tx.productoVariantes.findFirst({
          where: {
            codigo_barras: barcodeCandidate,
            id_variante: { not: idVariante },
            OR: [{ eliminado: false }, { eliminado: null }]
          }
        });

        if (prodOcupado || varOcupada) {
          finalBarcode = `VAR${idVariante}`;
          varWarning = `El código original "${barcodeCandidate}" ya está en uso. Se asignó "${finalBarcode}".`;
        } else {
          finalBarcode = barcodeCandidate;
        }
      } else {
        finalBarcode = `VAR${idVariante}`;
      }

      // 2. Reactivar variante
      await tx.productoVariantes.update({
        where: { id_variante: idVariante },
        data: {
          eliminado: false,
          codigo_barras: finalBarcode
        }
      });

      // 3. Asegurar que el producto padre esté activo a nivel global y visible ÚNICAMENTE en la sucursal activa (sId)
      await tx.productos.update({
        where: { id_producto: variante.id_producto },
        data: {
          es_variable: true,
          eliminado: false
        }
      });

      await tx.inventarioTiendas.upsert({
        where: { IdTienda_id_producto: { IdTienda: sId, id_producto: variante.id_producto } },
        update: { eliminado: false },
        create: {
          IdTienda: sId,
          id_producto: variante.id_producto,
          stock: 0,
          stock_minimo: 5,
          precio_compra: variante.Producto?.precio_compra ?? 0,
          precio_venta: variante.Producto?.precio_venta ?? 0,
          eliminado: false
        }
      });

      // 4. Sincronizar existencias en inventarioVariantes únicamente para sId (sin pisar otras tiendas)
      const [ultimoKardexVar, invExistentesAll] = await Promise.all([
        tx.kardex.findFirst({
          where: { IdTienda: sId, id_variante: idVariante },
          orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
        }),
        tx.inventarioVariantes.findMany({
          where: { id_variante: idVariante },
          select: { IdTienda: true }
        })
      ]);
      const stockVarSegunKardex = ultimoKardexVar ? ultimoKardexVar.stock_restante_despues : 0;

      const invLocalVar = await tx.inventarioVariantes.upsert({
        where: { id_variante_IdTienda: { id_variante: idVariante, IdTienda: sId } },
        update: { stock: stockVarSegunKardex },
        create: {
          id_variante: idVariante,
          IdTienda: sId,
          stock: stockVarSegunKardex,
          precio_compra: variante.precio_compra,
          precio_venta: variante.precio_venta,
          precio_tecnico: variante.precio_tecnico
        }
      });

      const tiendas = await tx.tiendas.findMany({ where: { Estado: 'Activo' } });
      const tiendasExistentesSet = new Set(invExistentesAll.map(iv => iv.IdTienda));
      const faltantesOtras = tiendas
        .filter(t => t.IdTienda !== sId && !tiendasExistentesSet.has(t.IdTienda))
        .map(t => ({
          id_variante: idVariante,
          IdTienda: t.IdTienda,
          stock: 0,
          precio_compra: variante.precio_compra,
          precio_venta: variante.precio_venta,
          precio_tecnico: variante.precio_tecnico
        }));
      if (faltantesOtras.length > 0) {
        await insertInvVariantesBatch(tx, faltantesOtras);
      }
      const currentStock = invLocalVar?.stock || 0;

      // 5. Registrar asiento en Kardex
      await tx.kardex.create({
        data: {
          IdTienda: sId,
          id_producto: variante.id_producto,
          id_variante: idVariante,
          id_usuario: effectiveUserId,
          fecha_movimiento: new Date(),
          tipo_movimiento: "RESTAURACIÓN DE VARIANTE",
          cantidad: 0,
          stock_restante_despues: currentStock,
          referencia: `Variante "${variante.nombre_variante}" restaurada desde papelera (Stock sincronizado con Kardex: ${currentStock})`
        }
      });

      return {
        success: true,
        warning: varWarning,
        codigo_asignado: finalBarcode
      };
    });
  } catch (error: any) {
    console.error("Error restaurando variante:", error);
    return { success: false, error: "Error al restaurar variante: " + (error?.message || String(error)) };
  }
}

export async function updateProducto(id_producto: number, idTiendaActual: number, data: any): Promise<{ success: boolean; error?: string; id_producto?: number }> {
  try {
    const userId = await resolveSessionUserId(data?.id_usuario);

    const effectiveParentBarcode = data.codigo_barras?.trim() || `PRD${id_producto}`;

    // Precargar tiendas activas y validar unicidad cruzada fuera de la transacción
    const [barcodeError, tiendas] = await Promise.all([
      validarCodigosBarrasCruzados(prisma, {
        parentBarcode: effectiveParentBarcode,
        excludeProductId: id_producto,
        variantes: data.variantes,
        esVariable: Boolean(data.es_variable)
      }),
      prisma.tiendas.findMany({ where: { Estado: 'Activo' } })
    ]);
    if (barcodeError) return { success: false, error: barcodeError };

    return await prisma.$transaction(async (tx) => {
      const kardexBatch: any[] = [];
      const invVarBatch: any[] = [];

      // 1. Actualizar producto global (manteniendo PRD{id} si el campo de código quedó vacío)
      await tx.productos.update({
        where: { id_producto },
        data: {
          codigo_barras: effectiveParentBarcode,
          nombre_producto: data.nombre_producto.toUpperCase().trim(),
          id_categoria: Number(data.id_categoria),
          aplica_precio_tecnico: data.aplica_precio_tecnico,
          precio_tecnico: data.precio_tecnico ? Number(data.precio_tecnico) : 0,
          id_proveedor: data.id_proveedor ? Number(data.id_proveedor) : null,
          es_servicio: data.es_servicio || false,
          es_regalia: data.es_regalia || false,
          es_variable: data.es_variable || false,
          imagen_1: data.imagen_1 || null,
          imagen_2: data.imagen_2 || null,
          imagen_3: data.imagen_3 || null,
          imagen_4: data.imagen_4 || null,
        }
      });

      // 2. Actualizar inventario local de la tienda activa
      const inventarioLocal = await tx.inventarioTiendas.findFirst({
        where: { id_producto, IdTienda: idTiendaActual }
      });

      if (inventarioLocal) {
        await tx.inventarioTiendas.update({
          where: { IdInventario: inventarioLocal.IdInventario },
          data: {
            stock_minimo: Number(data.stock_minimo || 5),
            id_ubicacion: data.id_ubicacion ? Number(data.id_ubicacion) : null,
            precio_compra: Number(data.precio_compra),
            precio_venta: Number(data.precio_venta)
          }
        });
      }

      // 3. Manejo de Variantes
      if (data.es_variable) {
        // A. Lectura única de variantes existentes junto con sus inventarios por tienda (elimina N+1 en el bucle)
        const variantesExistentesDB = await tx.productoVariantes.findMany({
          where: {
            id_producto: id_producto,
            OR: [{ eliminado: false }, { eliminado: null }]
          },
          include: {
            Inventarios: true
          }
        });

        const variantesMap = new Map(variantesExistentesDB.map(v => [v.id_variante, v]));

        const incomingVariantIds = new Set(
          (data.variantes || [])
            .filter((v: any) => v.id_variante)
            .map((v: any) => Number(v.id_variante))
        );

        // Procesar variantes eliminadas del formulario
        // Procesar variantes eliminadas del formulario (bloqueando si otra sucursal aún tiene stock > 0)
        const storeId = Number(idTiendaActual);
        const tiendasNameMap = new Map(tiendas.map(t => [t.IdTienda, t.Nombre]));
        const deletedVarIds: number[] = [];

        for (const varDB of variantesExistentesDB) {
          if (!incomingVariantIds.has(varDB.id_variante)) {
            const stockOtraSucursal = varDB.Inventarios.filter(
              iv => iv.IdTienda !== storeId && (iv.stock || 0) > 0
            );
            if (stockOtraSucursal.length > 0) {
              const detalleSucursales = stockOtraSucursal
                .map(iv => `${tiendasNameMap.get(iv.IdTienda) || `Tienda #${iv.IdTienda}`} (${iv.stock} uds)`)
                .join(", ");
              throw new Error(
                `No se puede eliminar globalmente la variante "${varDB.nombre_variante}" porque otra sucursal aún tiene stock disponible: ${detalleSucursales}.`
              );
            }
          }
        }

        for (const varDB of variantesExistentesDB) {
          if (!incomingVariantIds.has(varDB.id_variante)) {
            deletedVarIds.push(varDB.id_variante);
            const archiveVarCode = varDB.codigo_barras ? `DEL_${varDB.id_variante}_${varDB.codigo_barras}` : `DEL_${varDB.id_variante}`;
            await tx.productoVariantes.update({
              where: { id_variante: varDB.id_variante },
              data: { eliminado: true, codigo_barras: archiveVarCode }
            });

            // Registrar salida en Kardex para la sucursal actual si tenía stock
            for (const iv of varDB.Inventarios) {
              if (iv.IdTienda === storeId && (iv.stock || 0) > 0) {
                kardexBatch.push({
                  IdTienda: iv.IdTienda,
                  id_producto: id_producto,
                  id_variante: varDB.id_variante,
                  id_usuario: userId,
                  fecha_movimiento: new Date(),
                  tipo_movimiento: "SALIDA POR ELIMINACIÓN DE VARIANTE",
                  cantidad: iv.stock,
                  stock_restante_despues: 0,
                  referencia: `Variante "${varDB.nombre_variante}" eliminada del producto`
                });
              }
            }
          }
        }

        if (deletedVarIds.length > 0) {
          await tx.inventarioVariantes.updateMany({
            where: { id_variante: { in: deletedVarIds }, IdTienda: storeId },
            data: { stock: 0 }
          });
        }

        // B. Procesar las variantes entrantes (actualizar solo las modificadas o crear nuevas)
        if (Array.isArray(data.variantes)) {
          for (const vari of data.variantes) {
            const pCompra = (vari.precio_compra !== undefined && vari.precio_compra !== '') ? Number(vari.precio_compra) : (data.precio_compra ? Number(data.precio_compra) : 0);
            const pVenta = (vari.precio_venta !== undefined && vari.precio_venta !== '') ? Number(vari.precio_venta) : Number(data.precio_venta);
            const pTecnico = (vari.precio_tecnico !== undefined && vari.precio_tecnico !== '') ? Number(vari.precio_tecnico) : (data.precio_tecnico ? Number(data.precio_tecnico) : 0);
            const nombreNormalizado = vari.nombre_variante.toUpperCase().trim();

            if (vari.id_variante) {
              // Actualizar variante existente ÚNICAMENTE si sus datos o precios cambiaron
              const vId = Number(vari.id_variante);
              const barCode = vari.codigo_barras?.trim() || `VAR${vId}`;
              const existingVar = variantesMap.get(vId);

              const varDataChanged =
                !existingVar ||
                (existingVar.codigo_barras || '') !== barCode ||
                (existingVar.nombre_variante || '') !== nombreNormalizado ||
                Number(existingVar.precio_compra || 0) !== pCompra ||
                Number(existingVar.precio_venta || 0) !== pVenta ||
                Number(existingVar.precio_tecnico || 0) !== pTecnico ||
                Boolean(existingVar.eliminado);

              if (varDataChanged) {
                await tx.productoVariantes.update({
                  where: { id_variante: vId },
                  data: {
                    codigo_barras: barCode,
                    nombre_variante: nombreNormalizado,
                    precio_compra: pCompra,
                    precio_venta: pVenta,
                    precio_tecnico: pTecnico,
                    eliminado: false
                  }
                });
              }

              // Actualizar precios de la variante en la tienda activa solo si cambiaron (el stock no se toca desde edición)
              const invVar = existingVar?.Inventarios.find(iv => iv.IdTienda === idTiendaActual);
              if (invVar) {
                const invPricesChanged =
                  Number(invVar.precio_compra || 0) !== pCompra ||
                  Number(invVar.precio_venta || 0) !== pVenta ||
                  Number(invVar.precio_tecnico || 0) !== pTecnico;

                if (invPricesChanged) {
                  await tx.inventarioVariantes.update({
                    where: { id_inventario_variante: invVar.id_inventario_variante },
                    data: {
                      precio_compra: pCompra,
                      precio_venta: pVenta,
                      precio_tecnico: pTecnico
                    }
                  });
                }
              }
            } else {
              // Crear nueva variante
              const rawBarcode = vari.codigo_barras?.trim() || null;
              const tempVarBarcode = rawBarcode || `TEMP_VAR_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

              const nuevaVariante = await tx.productoVariantes.create({
                data: {
                  id_producto: id_producto,
                  codigo_barras: tempVarBarcode,
                  nombre_variante: nombreNormalizado,
                  precio_compra: pCompra,
                  precio_venta: pVenta,
                  precio_tecnico: pTecnico,
                  eliminado: false
                }
              });

              if (!rawBarcode) {
                await tx.productoVariantes.update({
                  where: { id_variante: nuevaVariante.id_variante },
                  data: { codigo_barras: `VAR${nuevaVariante.id_variante}` }
                });
              }

              const stockInicialVar = Number(vari.stock || vari.stock_inicial || 0);

              // Acumular inventario de esta variante para todas las tiendas
              for (const t of tiendas) {
                invVarBatch.push({
                  id_variante: nuevaVariante.id_variante,
                  IdTienda: t.IdTienda,
                  stock: t.IdTienda === idTiendaActual ? stockInicialVar : 0,
                  precio_compra: pCompra,
                  precio_venta: pVenta,
                  precio_tecnico: pTecnico
                });
              }

              // Acumular movimiento en Kardex si tiene stock inicial
              if (stockInicialVar > 0) {
                kardexBatch.push({
                  IdTienda: idTiendaActual,
                  id_producto: id_producto,
                  id_variante: nuevaVariante.id_variante,
                  id_usuario: userId,
                  fecha_movimiento: new Date(),
                  tipo_movimiento: "ENTRADA INICIAL",
                  cantidad: stockInicialVar,
                  stock_restante_despues: stockInicialVar,
                  referencia: `Stock inicial al crear variante "${nuevaVariante.nombre_variante}"`
                });
              }
            }
          }
        }

        await insertInvVariantesBatch(tx, invVarBatch);
      } else {
        // CERO PÉRDIDA DE DATOS: Si el producto deja de ser variable, migrar el stock de las variantes al producto padre antes de desactivarlas
        const [variantesExistentes, invsPadreExistentes] = await Promise.all([
          tx.productoVariantes.findMany({
            where: {
              id_producto: id_producto,
              OR: [{ eliminado: false }, { eliminado: null }]
            },
            include: {
              Inventarios: true
            }
          }),
          tx.inventarioTiendas.findMany({
            where: { id_producto: id_producto }
          })
        ]);

        const invPadreMap = new Map(invsPadreExistentes.map(ip => [ip.IdTienda, ip]));
        const storeId = Number(idTiendaActual);
        const tiendasNameMap = new Map(tiendas.map(t => [t.IdTienda, t.Nombre]));

        if (variantesExistentes.length > 0) {
          // Bloquear desactivación global de variantes si otra sucursal aún tiene stock > 0 en alguna variante
          for (const varDB of variantesExistentes) {
            const stockOtraSucursal = varDB.Inventarios.filter(
              iv => iv.IdTienda !== storeId && (iv.stock || 0) > 0
            );
            if (stockOtraSucursal.length > 0) {
              const detalleSucursales = stockOtraSucursal
                .map(iv => `${tiendasNameMap.get(iv.IdTienda) || `Tienda #${iv.IdTienda}`} (${iv.stock} uds)`)
                .join(", ");
              throw new Error(
                `No se puede desactivar el modo variable porque otra sucursal aún tiene stock disponible en la variante "${varDB.nombre_variante}": ${detalleSucursales}.`
              );
            }
          }

          for (const t of tiendas) {
            let stockTotalVariantesTienda = 0;
            for (const varDB of variantesExistentes) {
              const invV = varDB.Inventarios.find(iv => iv.IdTienda === t.IdTienda);
              const cant = invV?.stock || 0;
              if (cant > 0) {
                stockTotalVariantesTienda += cant;
                kardexBatch.push({
                  IdTienda: t.IdTienda,
                  id_producto: id_producto,
                  id_variante: varDB.id_variante,
                  id_usuario: userId,
                  fecha_movimiento: new Date(),
                  tipo_movimiento: "SALIDA POR BAJA DE VARIANTE",
                  cantidad: cant,
                  stock_restante_despues: 0,
                  referencia: `Stock de variante "${varDB.nombre_variante}" consolidado al producto base al desactivar variantes`
                });
              }
            }

            // Si había stock en variantes, sumarlo limpiamente al padre en esta tienda
            if (stockTotalVariantesTienda > 0) {
              const invPadre = invPadreMap.get(t.IdTienda);
              const stockPadrePrevio = invPadre?.stock || 0;
              const nuevoStockPadre = stockPadrePrevio + stockTotalVariantesTienda;

              if (invPadre) {
                await tx.inventarioTiendas.update({
                  where: { IdInventario: invPadre.IdInventario },
                  data: { stock: nuevoStockPadre }
                });
              } else {
                await tx.inventarioTiendas.create({
                  data: {
                    IdTienda: t.IdTienda,
                    id_producto: id_producto,
                    stock: nuevoStockPadre,
                    stock_minimo: 5,
                    precio_compra: Number(data.precio_compra || 0),
                    precio_venta: Number(data.precio_venta || 0)
                  }
                });
              }

              kardexBatch.push({
                IdTienda: t.IdTienda,
                id_producto: id_producto,
                id_variante: null,
                id_usuario: userId,
                fecha_movimiento: new Date(),
                tipo_movimiento: "ENTRADA POR CONSOLIDACION DE VARIANTES",
                cantidad: stockTotalVariantesTienda,
                stock_restante_despues: nuevoStockPadre,
                referencia: `Consolidación de stock de variantes al convertir a producto estándar (+${stockTotalVariantesTienda} uds)`
              });
            }
          }

          // Poner stock de todas las variantes a 0 en una sola operación
          await tx.inventarioVariantes.updateMany({
            where: {
              id_variante: { in: variantesExistentes.map(v => v.id_variante) }
            },
            data: { stock: 0 }
          });

          // Marcar variantes como eliminadas y archivar sus códigos para no bloquear índices únicos
          for (const varDB of variantesExistentes) {
            const arch = varDB.codigo_barras ? `DEL_${varDB.id_variante}_${varDB.codigo_barras}` : `DEL_${varDB.id_variante}`;
            await tx.productoVariantes.update({
              where: { id_variante: varDB.id_variante },
              data: { eliminado: true, codigo_barras: arch }
            });
          }
        }
      }

      // 4. Inserción masiva agrupada de todos los movimientos de Kardex acumulados
      await insertKardexBatch(tx, kardexBatch);

      // Verificar si tras las ediciones quedaron variantes activas reales
      const activeRestantes = await tx.productoVariantes.count({
        where: {
          id_producto: id_producto,
          OR: [{ eliminado: false }, { eliminado: null }]
        }
      });
      if (activeRestantes === 0) {
        await tx.productos.update({
          where: { id_producto },
          data: { es_variable: false }
        });
      }

      return { success: true };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error actualizando producto:", error);
    return { success: false, error: "No se pudo actualizar el producto: " + (error?.message || String(error)) };
  }
}

export async function eliminarVariante(id_variante: number, idTiendaActual: number): Promise<{ success: boolean; error?: string }> {
  try {
    const userId = await resolveSessionUserId();
    const storeId = Number(idTiendaActual);

    const variante = await prisma.productoVariantes.findUnique({
      where: { id_variante }
    });
    if (!variante) return { success: false, error: "Variante no encontrada." };

    // Verificar primero si otra sucursal aún tiene stock > 0 en esta variante antes de permitir su eliminación global
    const otrasTiendasConStock = await prisma.inventarioVariantes.findMany({
      where: { id_variante, IdTienda: { not: storeId }, stock: { gt: 0 } },
      include: { Tienda: { select: { Nombre: true } } }
    });

    if (otrasTiendasConStock.length > 0) {
      const detalleSucursales = otrasTiendasConStock
        .map(iv => `${iv.Tienda?.Nombre || `Tienda #${iv.IdTienda}`} (${iv.stock} uds)`)
        .join(", ");
      return {
        success: false,
        error: `No se puede eliminar la variante "${variante.nombre_variante}" porque otra sucursal aún tiene stock disponible: ${detalleSucursales}.`
      };
    }

    return await prisma.$transaction(async (tx) => {
      const storeId = Number(idTiendaActual);

      // 1. Dar de baja en Kardex y poner stock a 0 ÚNICAMENTE en la sucursal actual (aislamiento multi-tienda)
      const invVarsConStock = await tx.inventarioVariantes.findMany({
        where: { id_variante, IdTienda: storeId, stock: { gt: 0 } }
      });

      const kardexBatch = invVarsConStock.map(iv => ({
        IdTienda: iv.IdTienda,
        id_producto: variante.id_producto,
        id_variante: id_variante,
        id_usuario: userId,
        fecha_movimiento: new Date(),
        tipo_movimiento: "SALIDA POR ELIMINACIÓN DE VARIANTE",
        cantidad: iv.stock,
        stock_restante_despues: 0,
        referencia: `Variante "${variante.nombre_variante}" eliminada`
      }));

      await insertKardexBatch(tx, kardexBatch);

      await tx.inventarioVariantes.updateMany({
        where: { id_variante, IdTienda: storeId },
        data: { stock: 0 }
      });

      // 2. Re-verificar dentro de la transacción que ninguna otra sucursal tenga stock > 0 antes de archivar globalmente
      const otrasConStockTx = await tx.inventarioVariantes.count({
        where: { id_variante, IdTienda: { not: storeId }, stock: { gt: 0 } }
      });

      if (otrasConStockTx > 0) {
        throw new Error(
          `No se puede eliminar la variante "${variante.nombre_variante}" porque otra sucursal aún tiene stock disponible.`
        );
      }

      const archCode = variante.codigo_barras ? `DEL_${id_variante}_${variante.codigo_barras}` : `DEL_${id_variante}`;
      await tx.productoVariantes.update({
        where: { id_variante },
        data: { eliminado: true, codigo_barras: archCode }
      });

      // 3. Si ya no quedan variantes activas, el producto padre vuelve a no ser variable
      const activeRestantes = await tx.productoVariantes.count({
        where: {
          id_producto: variante.id_producto,
          OR: [{ eliminado: false }, { eliminado: null }]
        }
      });

      if (activeRestantes === 0) {
        await tx.productos.update({
          where: { id_producto: variante.id_producto },
          data: { es_variable: false }
        });
      }

      return { success: true };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error eliminando variante:", error);
    return { success: false, error: error?.message || "Error al eliminar la variante." };
  }
}

export async function separarVarianteAProductoNormal(id_variante: number, idTiendaActual: number): Promise<{ success: boolean; error?: string; nuevoProductoId?: number; nuevoNombre?: string }> {
  try {
    const userId = await resolveSessionUserId();

    const variante = await prisma.productoVariantes.findUnique({
      where: { id_variante },
      include: {
        Producto: true,
        Inventarios: true
      }
    });

    if (!variante) {
      return { success: false, error: "Variante no encontrada." };
    }

    const storeId = Number(idTiendaActual);
    const parentProduct = variante.Producto;
    const parentName = parentProduct.nombre_producto.trim();
    const varName = variante.nombre_variante.trim();

    // Determinar nombre del producto nuevo/restaurado
    let nuevoNombre = "";
    if (varName.toLowerCase().includes(parentName.toLowerCase())) {
      nuevoNombre = varName;
    } else if (parentName.toLowerCase().includes(varName.toLowerCase())) {
      nuevoNombre = parentName;
    } else {
      nuevoNombre = `${parentName} - ${varName}`;
    }

    const rawBarcode = variante.codigo_barras?.trim() || null;
    const tiendas = await prisma.tiendas.findMany({ where: { Estado: 'Activo' } });

    return await prisma.$transaction(async (tx) => {
      // Validar atómicamente si otra sucursal aún tiene stock > 0 en esta variante
      const otrasConStock = await tx.inventarioVariantes.findMany({
        where: {
          id_variante,
          IdTienda: { not: storeId },
          stock: { gt: 0 }
        },
        include: { Tienda: { select: { Nombre: true } } }
      });

      if (otrasConStock.length > 0) {
        const detalleSucursales = otrasConStock
          .map(iv => `${iv.Tienda?.Nombre || `Tienda #${iv.IdTienda}`} (${iv.stock} uds)`)
          .join(", ");
        throw new Error(
          `No se puede separar la variante "${variante.nombre_variante}" porque otra sucursal aún tiene stock disponible: ${detalleSucursales}.`
        );
      }
      const kardexBatch: any[] = [];
      let barcodeToAssign: string | null = null;
      let productoDestinoId: number | null = null;

      // Verificar si el código de barras ya existe en Productos
      if (rawBarcode) {
        const prodWithBarcode = await tx.productos.findUnique({
          where: { codigo_barras: rawBarcode }
        });

        if (prodWithBarcode) {
          if (prodWithBarcode.eliminado) {
            // Es un producto anterior que se había fusionado y desactivado. ¡Restaurarlo!
            const restored = await tx.productos.update({
              where: { id_producto: prodWithBarcode.id_producto },
              data: {
                eliminado: false,
                nombre_producto: nuevoNombre,
                id_categoria: parentProduct.id_categoria,
                id_proveedor: parentProduct.id_proveedor,
                precio_compra: Number(variante.precio_compra) > 0 ? variante.precio_compra : parentProduct.precio_compra,
                precio_venta: Number(variante.precio_venta) > 0 ? variante.precio_venta : parentProduct.precio_venta,
                precio_tecnico: variante.precio_tecnico ?? parentProduct.precio_tecnico,
                aplica_precio_tecnico: parentProduct.aplica_precio_tecnico,
                es_variable: false
              }
            });
            productoDestinoId = restored.id_producto;
          } else if (prodWithBarcode.id_producto === parentProduct.id_producto) {
            barcodeToAssign = null;
          } else {
            // Ya existe otro producto activo con este código
            barcodeToAssign = null;
          }
        } else {
          barcodeToAssign = rawBarcode;
        }
      }

      // Si no se restauró por código de barras, buscar si hay un producto inactivo con el mismo nombre
      if (!productoDestinoId) {
        const inactiveByName = await tx.productos.findFirst({
          where: {
            nombre_producto: nuevoNombre,
            eliminado: true
          }
        });

        if (inactiveByName) {
          const restored = await tx.productos.update({
            where: { id_producto: inactiveByName.id_producto },
            data: {
              eliminado: false,
              codigo_barras: barcodeToAssign,
              id_categoria: parentProduct.id_categoria,
              id_proveedor: parentProduct.id_proveedor,
              precio_compra: Number(variante.precio_compra) > 0 ? variante.precio_compra : parentProduct.precio_compra,
              precio_venta: Number(variante.precio_venta) > 0 ? variante.precio_venta : parentProduct.precio_venta,
              precio_tecnico: variante.precio_tecnico ?? parentProduct.precio_tecnico,
              aplica_precio_tecnico: parentProduct.aplica_precio_tecnico,
              es_variable: false
            }
          });
          productoDestinoId = restored.id_producto;
        } else {
          // Crear nuevo producto independiente
          const tempBarcode = barcodeToAssign || `TEMP_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const nuevoProd = await tx.productos.create({
            data: {
              nombre_producto: nuevoNombre,
              codigo_barras: tempBarcode,
              id_categoria: parentProduct.id_categoria,
              id_proveedor: parentProduct.id_proveedor,
              precio_compra: Number(variante.precio_compra) > 0 ? variante.precio_compra : parentProduct.precio_compra,
              precio_venta: Number(variante.precio_venta) > 0 ? variante.precio_venta : parentProduct.precio_venta,
              precio_tecnico: variante.precio_tecnico ?? parentProduct.precio_tecnico,
              aplica_precio_tecnico: parentProduct.aplica_precio_tecnico,
              es_variable: false,
              es_servicio: false,
              eliminado: false
            }
          });
          productoDestinoId = nuevoProd.id_producto;

          if (!barcodeToAssign) {
            await tx.productos.update({
              where: { id_producto: productoDestinoId },
              data: { codigo_barras: `PRD${productoDestinoId}` }
            });
          }
        }
      }

      // 1. Migrar primero el historial (Kardex, Ventas, Defectuosos) de la variante al producto destino
      await tx.kardex.updateMany({
        where: { id_variante: variante.id_variante },
        data: {
          id_producto: productoDestinoId,
          id_variante: null
        }
      });

      await tx.detalles_Venta.updateMany({
        where: { id_variante: variante.id_variante },
        data: {
          id_producto: productoDestinoId,
          id_variante: null
        }
      });

      await tx.inventario_Defectuoso.updateMany({
        where: { id_variante: variante.id_variante },
        data: {
          id_producto: productoDestinoId,
          id_variante: null
        }
      });

      // 2. Asignar existencias a todas las sucursales y registrar asiento único de auditoría sin duplicar stock en Kardex
      const existingInvsDestino = await tx.inventarioTiendas.findMany({
        where: { id_producto: productoDestinoId }
      });
      const existingInvMap = new Map(existingInvsDestino.map(inv => [inv.IdTienda, inv]));

      for (const t of tiendas) {
        const invVar = variante.Inventarios.find(iv => iv.IdTienda === t.IdTienda);
        const stockToAdd = invVar?.stock || 0;
        const precioCompra = invVar?.precio_compra || (Number(variante.precio_compra) > 0 ? variante.precio_compra : parentProduct.precio_compra);
        const precioVenta = invVar?.precio_venta || (Number(variante.precio_venta) > 0 ? variante.precio_venta : parentProduct.precio_venta);

        const existingInv = existingInvMap.get(t.IdTienda);
        const stockPrevio = existingInv?.stock || 0;
        const nuevoStock = stockPrevio + stockToAdd;

        if (existingInv) {
          await tx.inventarioTiendas.update({
            where: { IdInventario: existingInv.IdInventario },
            data: {
              stock: nuevoStock,
              eliminado: t.IdTienda === storeId ? false : existingInv.eliminado,
              precio_compra: precioCompra,
              precio_venta: precioVenta
            }
          });
        } else {
          await tx.inventarioTiendas.create({
            data: {
              IdTienda: t.IdTienda,
              id_producto: productoDestinoId,
              stock: nuevoStock,
              stock_minimo: 5,
              precio_compra: precioCompra,
              precio_venta: precioVenta,
              eliminado: false
            }
          });
        }

        if (stockToAdd > 0 || t.IdTienda === idTiendaActual) {
          const tieneHistorialMigrado = await tx.kardex.findFirst({
            where: { IdTienda: t.IdTienda, id_producto: productoDestinoId, id_variante: null },
            select: { id_kardex: true }
          });

          kardexBatch.push({
            IdTienda: t.IdTienda,
            id_producto: productoDestinoId,
            id_variante: null,
            id_usuario: userId,
            fecha_movimiento: new Date(),
            tipo_movimiento: tieneHistorialMigrado ? "SEPARACIÓN DE VARIANTE" : "ENTRADA POR SEPARACION",
            cantidad: tieneHistorialMigrado ? 0 : stockToAdd,
            stock_restante_despues: nuevoStock,
            referencia: `Separado de la variante "${variante.nombre_variante}" del producto "${parentProduct.nombre_producto}" (Stock resultante: ${nuevoStock})`
          });
        }
      }

      await insertKardexBatch(tx, kardexBatch);

      // 3. Poner stock a 0 en la variante y marcarla como eliminada
      await tx.inventarioVariantes.updateMany({
        where: { id_variante: variante.id_variante },
        data: { stock: 0 }
      });

      const archVarCode = variante.codigo_barras ? `SEP_${variante.id_variante}_${variante.codigo_barras}` : `SEP_${variante.id_variante}`;
      await tx.productoVariantes.update({
        where: { id_variante: variante.id_variante },
        data: {
          eliminado: true,
          codigo_barras: archVarCode
        }
      });

      // 4. Si el producto padre ya no tiene variantes activas, volver a es_variable: false
      const activeRestantes = await tx.productoVariantes.count({
        where: {
          id_producto: parentProduct.id_producto,
          OR: [{ eliminado: false }, { eliminado: null }]
        }
      });

      if (activeRestantes === 0) {
        await tx.productos.update({
          where: { id_producto: parentProduct.id_producto },
          data: { es_variable: false }
        });
      }

      return {
        success: true,
        nuevoProductoId: productoDestinoId,
        nuevoNombre
      };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error separando variante:", error);
    return {
      success: false,
      error: "Error al separar la variante: " + (error?.message || String(error))
    };
  }
}

// ==========================================
// CONTROL DE INVENTARIO DEFECTUOSO
// ==========================================

export async function reportarDefectuoso(
  idTienda: number | string,
  idProducto: number,
  cantidad: number,
  motivo: string,
  estado: string,
  passwordFirma: string,
  idVariante?: number
): Promise<{ success: boolean; error?: string }> {
  try {
    const storeId = Number(idTienda);

    // 1. Buscar al usuario por la contraseña
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });
    
    let usuarioFirmante = null;
    for (const u of todosLosUsuarios) {
      if (u.password_hash && bcrypt.compareSync(passwordFirma, u.password_hash)) {
        usuarioFirmante = u;
        break;
      }
    }

    if (!usuarioFirmante) {
      return { success: false, error: "Contraseña incorrecta. Autorización denegada." };
    }

    await createSession(
      usuarioFirmante.id_usuario,
      usuarioFirmante.usuario,
      usuarioFirmante.rol || "Tecnico"
    ).catch(() => {});

    // 2. Transacción interactiva atómica para descontar stock y registrar en Kardex
    return await prisma.$transaction(async (tx) => {
      let stockActual = 0;
      let idInventarioActual = 0;
      let isVariant = false;

      if (idVariante) {
        const invVar = await tx.inventarioVariantes.findFirst({
          where: { IdTienda: storeId, id_variante: idVariante }
        });
        if (!invVar) throw new Error("Variante no encontrada en inventario local.");
        stockActual = invVar.stock;
        idInventarioActual = invVar.id_inventario_variante;
        isVariant = true;
      } else {
        const invProd = await tx.inventarioTiendas.findFirst({
          where: { IdTienda: storeId, id_producto: idProducto }
        });
        if (!invProd) throw new Error("Producto no encontrado en inventario local.");
        const ultimoKardex = await tx.kardex.findFirst({
          where: { IdTienda: storeId, id_producto: idProducto, id_variante: null },
          orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
        });
        stockActual = ultimoKardex ? ultimoKardex.stock_restante_despues : invProd.stock;
        idInventarioActual = invProd.IdInventario;
      }

      if (stockActual < cantidad) {
        throw new Error("La cantidad a reportar supera el stock disponible.");
      }

      const nuevoStock = stockActual - cantidad;

      // A. Restar stock
      if (isVariant) {
        await tx.inventarioVariantes.update({
          where: { id_inventario_variante: idInventarioActual },
          data: { stock: nuevoStock }
        });
      } else {
        await tx.inventarioTiendas.update({
          where: { IdInventario: idInventarioActual },
          data: { stock: nuevoStock }
        });
      }

      // B. Registrar en Kardex
      await tx.kardex.create({
        data: {
          IdTienda: storeId,
          id_producto: idProducto,
          id_variante: idVariante || null,
          id_usuario: usuarioFirmante.id_usuario,
          fecha_movimiento: new Date(),
          tipo_movimiento: "SALIDA POR DEFECTO",
          cantidad: cantidad,
          stock_restante_despues: nuevoStock,
          referencia: `Reporte Defectuoso: ${motivo}`
        }
      });

      // C. Crear registro en Inventario_Defectuoso
      await tx.inventario_Defectuoso.create({
        data: {
          IdTienda: storeId,
          id_producto: idProducto,
          id_variante: idVariante || null,
          cantidad: cantidad,
          id_usuario: usuarioFirmante.id_usuario,
          motivo: motivo,
          estado: estado
        }
      });

      return { success: true };
    });
  } catch (error: any) {
    console.error("Error reportando defectuoso:", error);
    return { success: false, error: "No se pudo reportar el inventario defectuoso." };
  }
}

export async function getInventarioDefectuoso(idTienda: number | string) {
  try {
    const storeId = Number(idTienda);
    const defectuosos = await prisma.inventario_Defectuoso.findMany({
      where: { IdTienda: storeId },
      include: {
        Producto: true,
        Variante: { select: { id_variante: true, nombre_variante: true, codigo_barras: true } },
        Usuario: { select: { usuario: true } }
      },
      orderBy: { fecha_registro: 'desc' }
    });

    const data = defectuosos.map((d: any) => ({
      id_defecto: d.id_defecto,
      id_producto: d.id_producto,
      id_variante: d.id_variante,
      producto: d.Producto.nombre_producto,
      codigo: d.Producto.codigo_barras,
      variante: d.Variante?.nombre_variante || null,
      codigo_variante: d.Variante?.codigo_barras || null,
      cantidad: d.cantidad,
      fecha: d.fecha_registro,
      usuario: d.Usuario?.usuario || 'Desconocido',
      motivo: d.motivo,
      estado: d.estado
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error("Error obteniendo defectuosos:", error);
    return { success: false, error: "No se pudo obtener la lista de defectuosos." };
  }
}

export async function updateEstadoDefectuoso(idDefecto: number, nuevoEstado: string) {
  try {
    await prisma.inventario_Defectuoso.update({
      where: { id_defecto: idDefecto },
      data: { estado: nuevoEstado }
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error actualizando estado defectuoso:", error);
    return { success: false, error: "No se pudo actualizar el estado." };
  }
}

export async function createCategoria(nombre_categoria: string) {
  try {
    const cat = await prisma.categorias_Productos.create({
      data: { nombre_categoria }
    });
    return { success: true, data: cat };
  } catch (error: any) {
    console.error('Error creating categoria:', error);
    return { success: false, error: error.message };
  }
}

// ==========================================
// HERRAMIENTA DE UNIFICACION (MERGE)
// ==========================================

export async function getSuggestedMerges(id_producto: number) {
  try {
    const parent = await prisma.productos.findUnique({
      where: { id_producto }
    });
    
    if (!parent) return { success: false, data: [] };

    const suggestions = await prisma.productos.findMany({
      where: {
        id_categoria: parent.id_categoria,
        id_producto: { not: id_producto },
        OR: [{ eliminado: false }, { eliminado: null }],
        NOT: { es_variable: true }
      },
      select: {
        id_producto: true,
        nombre_producto: true,
        codigo_barras: true,
        precio_venta: true,
        precio_compra: true
      }
    });

    const data = suggestions.map(p => ({
      id_producto: p.id_producto,
      nombre_producto: p.nombre_producto,
      codigo_barras: p.codigo_barras || '',
      precio_venta: Number(p.precio_venta || 0),
      precio_compra: Number(p.precio_compra || 0)
    }));

    return { success: true, data };
  } catch (error) {
    return { success: false, error: "Error obteniendo sugerencias" };
  }
}

export async function mergeProductosIntoVariant(id_padre: number, ids_hijos: number[]): Promise<{ success: boolean; error?: string }> {
  try {
    const userId = await resolveSessionUserId();
    const [parent, tiendas] = await Promise.all([
      prisma.productos.findUnique({ where: { id_producto: id_padre } }),
      prisma.tiendas.findMany({ where: { Estado: 'Activo' } })
    ]);
    if (!parent) return { success: false, error: "Producto padre no encontrado" };

    return await prisma.$transaction(async (tx) => {
      const kardexBatch: any[] = [];
      const invVarBatch: any[] = [];

      if (!parent.es_variable) {
        await tx.productos.update({
          where: { id_producto: id_padre },
          data: { es_variable: true }
        });
      }

      // Precargar todos los productos hijos y sus inventarios en una sola consulta
      const hijosDB = await tx.productos.findMany({
        where: { id_producto: { in: ids_hijos } },
        include: { InventarioTiendas: true }
      });
      const hijosMap = new Map(hijosDB.map(h => [h.id_producto, h]));

      for (const id_hijo of ids_hijos) {
        const hijo = hijosMap.get(id_hijo);
        if (!hijo || hijo.eliminado) continue;

        const rawBarcode = hijo.codigo_barras?.trim() || null;
        const invsHijo = hijo.InventarioTiendas || [];

        // Liberar el código del producto absorbido con prefijo único MERGED_ para evitar colisiones UNIQUE en SQL Server
        const archiveBarcode = rawBarcode ? `MERGED_${hijo.id_producto}_${rawBarcode}` : `MERGED_${hijo.id_producto}`;
        await tx.productos.update({
          where: { id_producto: id_hijo },
          data: { 
            eliminado: true,
            codigo_barras: archiveBarcode
          }
        });

        await tx.inventarioTiendas.updateMany({
          where: { id_producto: id_hijo },
          data: { eliminado: true, stock: 0 }
        });

        // Verificar si este código ya existe en variantes
        let barcodeToAssign: string | null = rawBarcode;
        if (rawBarcode) {
          const existingVar = await tx.productoVariantes.findUnique({
            where: { codigo_barras: rawBarcode }
          });
          if (existingVar) {
            barcodeToAssign = null; // Evitar colisión
          }
        }

        const tempVarCode = barcodeToAssign || `TEMP_MERGE_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

        const nuevaVariante = await tx.productoVariantes.create({
          data: {
            id_producto: id_padre,
            codigo_barras: tempVarCode,
            nombre_variante: hijo.nombre_producto.toUpperCase().trim(),
            precio_compra: hijo.precio_compra,
            precio_venta: hijo.precio_venta,
            precio_tecnico: hijo.precio_tecnico,
            eliminado: false
          }
        });

        if (!barcodeToAssign) {
          await tx.productoVariantes.update({
            where: { id_variante: nuevaVariante.id_variante },
            data: { codigo_barras: `VAR${nuevaVariante.id_variante}` }
          });
        }

        // Migrar historial primero: Kardex, Detalles_Venta, Inventario_Defectuoso
        await tx.kardex.updateMany({
          where: { id_producto: id_hijo },
          data: {
            id_producto: id_padre,
            id_variante: nuevaVariante.id_variante
          }
        });

        await tx.detalles_Venta.updateMany({
          where: { id_producto: id_hijo },
          data: {
            id_producto: id_padre,
            id_variante: nuevaVariante.id_variante
          }
        });

        await tx.inventario_Defectuoso.updateMany({
          where: { id_producto: id_hijo },
          data: {
            id_producto: id_padre,
            id_variante: nuevaVariante.id_variante
          }
        });

        for (const t of tiendas) {
          const invH = invsHijo.find(ih => ih.IdTienda === t.IdTienda);
          const stockHijo = invH?.stock || 0;

          invVarBatch.push({
            id_variante: nuevaVariante.id_variante,
            IdTienda: t.IdTienda,
            stock: stockHijo,
            precio_compra: invH?.precio_compra || hijo.precio_compra,
            precio_venta: invH?.precio_venta || hijo.precio_venta,
            precio_tecnico: hijo.precio_tecnico
          });

          // Acumular asiento obligatorio de auditoría en Kardex para la fusión
          if (stockHijo > 0 || invH) {
            kardexBatch.push({
              IdTienda: t.IdTienda,
              id_producto: id_padre,
              id_variante: nuevaVariante.id_variante,
              id_usuario: userId,
              fecha_movimiento: new Date(),
              tipo_movimiento: "FUSIÓN A VARIANTE",
              cantidad: stockHijo,
              stock_restante_despues: stockHijo,
              referencia: `Producto "${hijo.nombre_producto}" (ID #${id_hijo}) fusionado como variante de "${parent.nombre_producto}"`
            });
          }
        }
      }

      // Inserciones masivas agrupadas de InventarioVariantes y Kardex
      await insertInvVariantesBatch(tx, invVarBatch);
      await insertKardexBatch(tx, kardexBatch);

      return { success: true };
    }, VARIANT_TX_OPTIONS);
  } catch (error: any) {
    console.error("Error en merge:", error);
    return { success: false, error: "Error: " + (error?.message || error?.toString() || "Desconocido") };
  }
}

// Función de normalización segura para variantes huérfanas sin código
export async function normalizarCodigosVariantes() {
  try {
    const variantesSinCodigo = await prisma.productoVariantes.findMany({
      where: {
        OR: [
          { codigo_barras: null },
          { codigo_barras: "" }
        ]
      }
    });

    for (const v of variantesSinCodigo) {
      await prisma.productoVariantes.update({
        where: { id_variante: v.id_variante },
        data: { codigo_barras: `VAR${v.id_variante}` }
      });
    }

    return { success: true, count: variantesSinCodigo.length };
  } catch (error: any) {
    console.error("Error normalizando variantes:", error);
    return { success: false, error: error.message };
  }
}

// ==========================================
// AUDITORÍA FÍSICA Y CONTEO CÍCLICO
// ==========================================

export async function getTiendas() {
  try {
    const tiendas = await prisma.tiendas.findMany({
      where: { Estado: 'Activo' },
      select: { IdTienda: true, Nombre: true },
      orderBy: { Nombre: 'asc' }
    });
    return { success: true, data: tiendas };
  } catch (error) {
    return { success: false, data: [] };
  }
}

export async function getProductosPorUbicacion(idTienda: number | string, idUbicacion: number | string | null) {
  try {
    const storeId = Number(idTienda);
    const ubicacionId = (idUbicacion === null || idUbicacion === '' || idUbicacion === 'null' || Number(idUbicacion) === 0) 
      ? null 
      : Number(idUbicacion);

    const whereTienda: any = {
      IdTienda: storeId,
      eliminado: false,
      Producto: { eliminado: false }
    };

    if (ubicacionId !== null) {
      whereTienda.id_ubicacion = ubicacionId;
    } else {
      whereTienda.id_ubicacion = null;
    }

    // 1. Extraer en paralelo productos estándar de InventarioTiendas y variantes de InventarioVariantes
    const [itemsTienda, variantesTienda] = await Promise.all([
      prisma.inventarioTiendas.findMany({
        where: whereTienda,
        include: {
          Producto: {
            include: {
              Categoria: true,
              Variantes: {
                where: { eliminado: false }
              }
            }
          },
          Ubicacion: true
        },
        orderBy: { Producto: { nombre_producto: 'asc' } }
      }),
      prisma.inventarioVariantes.findMany({
        where: {
          IdTienda: storeId,
          Variante: {
            eliminado: false,
            Producto: {
              eliminado: false,
              InventarioTiendas: {
                some: {
                  IdTienda: storeId,
                  id_ubicacion: ubicacionId,
                  eliminado: false
                }
              }
            }
          }
        },
        include: {
          Variante: {
            include: {
              Producto: {
                include: {
                  Categoria: true,
                  InventarioTiendas: {
                    where: {
                      IdTienda: storeId,
                      id_ubicacion: ubicacionId,
                      eliminado: false
                    },
                    include: {
                      Ubicacion: true
                    }
                  }
                }
              }
            }
          }
        },
        orderBy: [
          { Variante: { Producto: { nombre_producto: 'asc' } } },
          { Variante: { nombre_variante: 'asc' } }
        ]
      })
    ]);

    const productosParaAuditoria: any[] = [];

    // 2. Mapear productos estándar o productos base de InventarioTiendas
    for (const inv of itemsTienda) {
      const prod = inv.Producto;
      const activeVariantes = prod.Variantes || [];
      const hasVariants = activeVariantes.length > 0;

      if (!hasVariants && !prod.es_variable) {
        // Producto estándar sin variantes
        productosParaAuditoria.push({
          id_inventario: inv.IdInventario,
          id_producto: prod.id_producto,
          id_variante: null,
          is_variant: false,
          codigo_barras: prod.codigo_barras?.trim() || "",
          nombre: prod.nombre_producto,
          categoria: prod.Categoria?.nombre_categoria || "Sin Categoría",
          stock_esperado: inv.stock || 0,
          ubicacion: inv.Ubicacion?.nombre_ubicacion || (ubicacionId === null ? "Sin Ubicación" : "Ubicación Asignada")
        });
      } else if (inv.stock > 0) {
        // Si el producto padre variable tiene unidades registradas directamente en su base
        productosParaAuditoria.push({
          id_inventario: inv.IdInventario,
          id_producto: prod.id_producto,
          id_variante: null,
          is_variant: false,
          codigo_barras: prod.codigo_barras?.trim() || "",
          nombre: `${prod.nombre_producto} (Stock Base)`,
          categoria: prod.Categoria?.nombre_categoria || "Sin Categoría",
          stock_esperado: inv.stock,
          ubicacion: inv.Ubicacion?.nombre_ubicacion || (ubicacionId === null ? "Sin Ubicación" : "Ubicación Asignada")
        });
      }
    }

    // 3. Mapear variantes extraídas directamente de InventarioVariantes (con su código de barras propio)
    for (const iv of variantesTienda) {
      const v = iv.Variante;
      const prod = v.Producto;
      const ubicacionNombre = prod.InventarioTiendas?.[0]?.Ubicacion?.nombre_ubicacion || 
                              (ubicacionId === null ? "Sin Ubicación" : "Ubicación Asignada");

      productosParaAuditoria.push({
        id_inventario: iv.id_inventario_variante,
        id_producto: prod.id_producto,
        id_variante: v.id_variante,
        is_variant: true,
        codigo_barras: v.codigo_barras?.trim() || `VAR${v.id_variante}`,
        nombre: `${prod.nombre_producto} - ${v.nombre_variante}`,
        categoria: prod.Categoria?.nombre_categoria || "Sin Categoría",
        stock_esperado: iv.stock || 0,
        ubicacion: ubicacionNombre
      });
    }

    // Ordenar alfabéticamente el array unificado para comodidad visual del usuario
    productosParaAuditoria.sort((a, b) => a.nombre.localeCompare(b.nombre));

    return { success: true, data: productosParaAuditoria };
  } catch (error: any) {
    console.error("Error al cargar productos para auditoría:", error);
    return { success: false, error: "Error al cargar productos de la ubicación." };
  }
}

export async function aplicarAjusteAuditoria(data: {
  tiendaId: number;
  idUbicacion: number | null;
  nombreUbicacion: string;
  usuarioId: number;
  ajustes: {
    id_producto: number;
    id_variante?: number | null;
    is_variant: boolean;
    codigo_barras?: string;
    nombre: string;
    stock_esperado: number;
    conteo_fisico: number;
    diferencia: number;
    transferir_a_id_ubicacion?: number | null;
    nombre_nueva_ubicacion?: string;
  }[];
}) {
  try {
    const { tiendaId, idUbicacion, nombreUbicacion, usuarioId, ajustes } = data;

    if (!ajustes || ajustes.length === 0) {
      return { success: false, error: "No hay ajustes para procesar." };
    }

    const resultado = await prisma.$transaction(async (tx) => {
      // 1. Validar usuario y permisos de autorización
      const usuario = await tx.usuarios.findUnique({
        where: { id_usuario: usuarioId }
      });

      if (!usuario || usuario.estado !== 'Activo') {
        throw new Error("Usuario no encontrado o inactivo.");
      }

      let permisos: Record<string, any> = {};
      try {
        permisos = JSON.parse(usuario.permisos || "{}");
      } catch (e) {}

      const tienePermiso = usuario.rol === 'Administrador' || 
                           Boolean(permisos.autorizar_auditoria) || 
                           Boolean(permisos.permiso_auditoria) ||
                           Boolean((usuario as any).permiso_auditoria);

      if (!tienePermiso) {
        throw new Error("Permiso denegado: Se requiere rol de Administrador o permiso para autorizar auditorías de inventario.");
      }

      // 2. Crear Lote de Auditoría (Cabecera para Historial y Ctrl+Z)
      const descuadresCount = ajustes.filter(a => a.diferencia !== 0 || a.transferir_a_id_ubicacion).length;

      const loteCreado = await tx.auditorias_Lotes.create({
        data: {
          id_tienda: tiendaId,
          id_usuario: usuarioId,
          id_ubicacion: idUbicacion,
          nombre_ubicacion: nombreUbicacion || 'General',
          estado: 'Aplicada',
          total_articulos: ajustes.length,
          total_descuadres: descuadresCount,
        }
      });

      // 3. Crear Detalles del Lote
      const detallesData = ajustes.map(item => {
        let tipoAjuste = "AJUSTE_CANTIDAD";
        if (item.transferir_a_id_ubicacion) {
          tipoAjuste = "TRANSFERENCIA";
        } else if (item.stock_esperado > 0 && item.conteo_fisico === 0) {
          tipoAjuste = "MERMA";
        }

        return {
          id_lote: loteCreado.id_lote,
          id_producto: item.id_producto,
          id_variante: item.id_variante || null,
          nombre_producto: item.nombre,
          codigo_barras: item.codigo_barras || null,
          cantidad_esperada: item.stock_esperado,
          cantidad_fisica: item.conteo_fisico,
          diferencia: item.diferencia,
          tipo_ajuste: tipoAjuste,
          id_ubicacion_origen: idUbicacion,
          id_ubicacion_destino: item.transferir_a_id_ubicacion ? Number(item.transferir_a_id_ubicacion) : null,
          nombre_ubicacion_destino: item.nombre_nueva_ubicacion || null,
        };
      });

      for (let i = 0; i < detallesData.length; i += 50) {
        const chunk = detallesData.slice(i, i + 50);
        await tx.auditorias_Detalles.createMany({ data: chunk });
      }

      // 4. Procesar ajustes en inventario y preparar Kardex
      const kardexBatch: any[] = [];

      for (const item of ajustes) {
        // CASO A: TRANSFERENCIA DE UBICACIÓN (El producto fue movido a otra vitrina/estante)
        if (item.transferir_a_id_ubicacion) {
          const targetUbicacionId = Number(item.transferir_a_id_ubicacion);

          // Actualizar la ubicación del producto en la tienda
          await tx.inventarioTiendas.updateMany({
            where: {
              IdTienda: tiendaId,
              id_producto: item.id_producto
            },
            data: {
              id_ubicacion: targetUbicacionId
            }
          });

          const destinoNombre = item.nombre_nueva_ubicacion || `Ubicación #${targetUbicacionId}`;
          const refTexto = `Movido de ${nombreUbicacion || 'Sin Ubicación'} a ${destinoNombre} durante auditoría (Lote #${loteCreado.id_lote})`.slice(0, 255);

          kardexBatch.push({
            IdTienda: tiendaId,
            id_producto: item.id_producto,
            id_variante: item.id_variante || null,
            id_usuario: usuarioId,
            fecha_movimiento: new Date(),
            tipo_movimiento: "TRASLADO INTERNO DE UBICACIÓN",
            cantidad: item.stock_esperado,
            stock_restante_despues: item.stock_esperado,
            referencia: refTexto
          });
          continue;
        }

        // CASO B: AJUSTE DE CANTIDAD / MERMA (PÉRDIDA O SOBRANTE)
        if (item.diferencia === 0) continue; // Solo procesar los que tuvieron descuadre

        const tipoMovimiento = item.diferencia > 0 
          ? "ENTRADA POR AUDITORÍA FÍSICA" 
          : "SALIDA POR AJUSTE DE AUDITORÍA";
        const cantidadAbs = Math.abs(item.diferencia);
        const refTexto = `Ajuste auditoría Lote #${loteCreado.id_lote}: ${nombreUbicacion || 'General'} (Esperado: ${item.stock_esperado}, Físico: ${item.conteo_fisico})`.slice(0, 255);

        if (item.is_variant && item.id_variante) {
          // Actualizar variante
          const invVar = await tx.inventarioVariantes.findUnique({
            where: {
              id_variante_IdTienda: {
                id_variante: item.id_variante,
                IdTienda: tiendaId
              }
            }
          });

          if (invVar) {
            await tx.inventarioVariantes.update({
              where: { id_inventario_variante: invVar.id_inventario_variante },
              data: { stock: item.conteo_fisico }
            });
          } else {
            await tx.inventarioVariantes.create({
              data: {
                IdTienda: tiendaId,
                id_variante: item.id_variante,
                stock: item.conteo_fisico
              }
            });
          }

          kardexBatch.push({
            IdTienda: tiendaId,
            id_producto: item.id_producto || null,
            id_variante: item.id_variante,
            id_usuario: usuarioId,
            fecha_movimiento: new Date(),
            tipo_movimiento: tipoMovimiento,
            cantidad: cantidadAbs,
            stock_restante_despues: item.conteo_fisico,
            referencia: refTexto
          });
        } else {
          // Actualizar producto estándar
          const invStd = await tx.inventarioTiendas.findFirst({
            where: {
              IdTienda: tiendaId,
              id_producto: item.id_producto
            }
          });

          if (invStd) {
            await tx.inventarioTiendas.update({
              where: { IdInventario: invStd.IdInventario },
              data: { stock: item.conteo_fisico }
            });
          }

          kardexBatch.push({
            IdTienda: tiendaId,
            id_producto: item.id_producto,
            id_variante: null,
            id_usuario: usuarioId,
            fecha_movimiento: new Date(),
            tipo_movimiento: tipoMovimiento,
            cantidad: cantidadAbs,
            stock_restante_despues: item.conteo_fisico,
            referencia: refTexto
          });
        }
      }

      // Inserción en batch de Kardex en chunks de 50 (protección 2100 parámetros SQL Server)
      if (kardexBatch.length > 0) {
        for (let i = 0; i < kardexBatch.length; i += 50) {
          const chunk = kardexBatch.slice(i, i + 50);
          await tx.kardex.createMany({ data: chunk });
        }
      }

      return { 
        idLote: loteCreado.id_lote,
        totalAjustados: kardexBatch.length,
        totalDescuadres: descuadresCount 
      };
    }, {
      maxWait: 10000,
      timeout: 30000
    });

    return { 
      success: true, 
      message: `Auditoría (Lote #${resultado.idLote}) aplicada con éxito. Se procesaron ${resultado.totalAjustados} registros en inventario y Kardex.`,
      data: resultado 
    };
  } catch (error: any) {
    console.error("Error al aplicar ajuste de auditoría:", error);
    return { success: false, error: error.message || "Error procesando el ajuste de auditoría." };
  }
}

export async function revertirAuditoria(data: {
  idLote: number;
  usuarioId: number;
  motivo?: string;
}) {
  try {
    const { idLote, usuarioId, motivo } = data;

    const resultado = await prisma.$transaction(async (tx) => {
      // 1. Validar usuario y permisos
      const usuario = await tx.usuarios.findUnique({
        where: { id_usuario: usuarioId }
      });

      if (!usuario || usuario.estado !== 'Activo') {
        throw new Error("Usuario no encontrado o inactivo.");
      }

      let permisos: Record<string, any> = {};
      try {
        permisos = JSON.parse(usuario.permisos || "{}");
      } catch (e) {}

      const tienePermiso = usuario.rol === 'Administrador' || 
                           Boolean(permisos.autorizar_auditoria) || 
                           Boolean(permisos.permiso_auditoria) ||
                           Boolean((usuario as any).permiso_auditoria);

      if (!tienePermiso) {
        throw new Error("Permiso denegado: Se requiere rol de Administrador o permiso para autorizar la reversión de auditorías.");
      }

      // 2. Obtener el lote con sus detalles
      const lote = await tx.auditorias_Lotes.findUnique({
        where: { id_lote: idLote },
        include: {
          Detalles: true
        }
      });

      if (!lote) {
        throw new Error(`El lote de auditoría #${idLote} no existe.`);
      }

      if (lote.estado === 'Revertida') {
        throw new Error(`El lote #${idLote} ya fue revertido previamente el ${lote.fecha_reversion ? formatHN(lote.fecha_reversion) : ''}.`);
      }

      const kardexBatch: any[] = [];
      let revertidosCount = 0;

      // 3. Procesar cada detalle con matemática inversa al stock ACTUAL
      for (const det of lote.Detalles) {
        // CASO A: REVERSIÓN DE TRANSFERENCIA DE UBICACIÓN
        if (det.tipo_ajuste === 'TRANSFERENCIA') {
          if (det.id_producto) {
            // Devolver la ubicación a su origen original
            await tx.inventarioTiendas.updateMany({
              where: {
                IdTienda: lote.id_tienda,
                id_producto: det.id_producto
              },
              data: {
                id_ubicacion: det.id_ubicacion_origen
              }
            });

            kardexBatch.push({
              IdTienda: lote.id_tienda,
              id_producto: det.id_producto,
              id_variante: det.id_variante || null,
              id_usuario: usuarioId,
              fecha_movimiento: new Date(),
              tipo_movimiento: `REVERSIÓN AUDITORÍA LOTE #${lote.id_lote}`.slice(0, 50),
              cantidad: det.cantidad_esperada,
              stock_restante_despues: det.cantidad_esperada,
              referencia: `Reversión Lote #${lote.id_lote}: Ubicación devuelta a ${lote.nombre_ubicacion || 'Origen'}`.slice(0, 255)
            });
            revertidosCount++;
          }
          continue;
        }

        // CASO B: REVERSIÓN MATEMÁTICA DE AJUSTE / MERMA
        // Si diferencia fue +3 (físico > esperado), al revertir restamos 3: nuevo_stock = stock_actual - (+3)
        // Si diferencia fue -3 (físico < esperado), al revertir sumamos 3: nuevo_stock = stock_actual - (-3) = stock_actual + 3
        if (det.diferencia === 0) continue;

        if (det.id_variante) {
          // Revertir variante
          const invVar = await tx.inventarioVariantes.findUnique({
            where: {
              id_variante_IdTienda: {
                id_variante: det.id_variante,
                IdTienda: lote.id_tienda
              }
            }
          });

          const currentStock = invVar ? invVar.stock : 0;
          const nuevoStock = Math.max(0, currentStock - det.diferencia);

          if (invVar) {
            await tx.inventarioVariantes.update({
              where: { id_inventario_variante: invVar.id_inventario_variante },
              data: { stock: nuevoStock }
            });
          } else {
            await tx.inventarioVariantes.create({
              data: {
                IdTienda: lote.id_tienda,
                id_variante: det.id_variante,
                stock: nuevoStock
              }
            });
          }

          kardexBatch.push({
            IdTienda: lote.id_tienda,
            id_producto: det.id_producto || null,
            id_variante: det.id_variante,
            id_usuario: usuarioId,
            fecha_movimiento: new Date(),
            tipo_movimiento: `REVERSIÓN AUDITORÍA LOTE #${lote.id_lote}`.slice(0, 50),
            cantidad: Math.abs(det.diferencia),
            stock_restante_despues: nuevoStock,
            referencia: `Reversión Lote #${lote.id_lote}: Inverso de diferencia (${det.diferencia > 0 ? '-' : '+'}${Math.abs(det.diferencia)})`.slice(0, 255)
          });
          revertidosCount++;
        } else if (det.id_producto) {
          // Revertir producto estándar
          const invStd = await tx.inventarioTiendas.findFirst({
            where: {
              IdTienda: lote.id_tienda,
              id_producto: det.id_producto
            }
          });

          const currentStock = invStd ? invStd.stock : 0;
          const nuevoStock = Math.max(0, currentStock - det.diferencia);

          if (invStd) {
            await tx.inventarioTiendas.update({
              where: { IdInventario: invStd.IdInventario },
              data: { stock: nuevoStock }
            });
          }

          kardexBatch.push({
            IdTienda: lote.id_tienda,
            id_producto: det.id_producto,
            id_variante: null,
            id_usuario: usuarioId,
            fecha_movimiento: new Date(),
            tipo_movimiento: `REVERSIÓN AUDITORÍA LOTE #${lote.id_lote}`.slice(0, 50),
            cantidad: Math.abs(det.diferencia),
            stock_restante_despues: nuevoStock,
            referencia: `Reversión Lote #${lote.id_lote}: Inverso de diferencia (${det.diferencia > 0 ? '-' : '+'}${Math.abs(det.diferencia)})`.slice(0, 255)
          });
          revertidosCount++;
        }
      }

      // Guardar Kardex en chunks de 50
      if (kardexBatch.length > 0) {
        for (let i = 0; i < kardexBatch.length; i += 50) {
          const chunk = kardexBatch.slice(i, i + 50);
          await tx.kardex.createMany({ data: chunk });
        }
      }

      // 4. Marcar lote como 'Revertida'
      await tx.auditorias_Lotes.update({
        where: { id_lote: lote.id_lote },
        data: {
          estado: 'Revertida',
          fecha_reversion: new Date(),
          id_usuario_revierte: usuarioId,
          motivo_reversion: motivo || 'Reversión segura de auditoría (Ctrl+Z)'
        }
      });

      return {
        idLote: lote.id_lote,
        totalRevertidos: revertidosCount
      };
    }, {
      maxWait: 10000,
      timeout: 30000
    });

    return {
      success: true,
      message: `Auditoría Lote #${resultado.idLote} revertida con éxito. Se restauraron los stocks matemáticamente sin afectar ventas posteriores.`,
      data: resultado
    };
  } catch (error: any) {
    console.error("Error al revertir auditoría:", error);
    return { success: false, error: error.message || "Error al revertir el lote de auditoría." };
  }
}

export async function getHistorialAuditorias(tiendaId: number) {
  try {
    if (!tiendaId) return { success: true, data: [] };

    const lotes = await prisma.auditorias_Lotes.findMany({
      where: { id_tienda: tiendaId },
      orderBy: { fecha: 'desc' },
      take: 50,
      include: {
        Usuario: {
          select: { usuario: true, rol: true }
        },
        UsuarioRevierte: {
          select: { usuario: true, rol: true }
        },
        Detalles: {
          orderBy: { id_detalle: 'asc' }
        }
      }
    });

    return { success: true, data: lotes };
  } catch (error: any) {
    console.error("Error al obtener historial de auditorías:", error);
    return { success: false, error: "No se pudo cargar el historial de auditorías." };
  }
}

