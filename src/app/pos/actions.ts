"use server";

import { prisma } from "@/lib/prisma";
import bcrypt from 'bcryptjs';
import { getSession } from "@/lib/auth";
import { isCajaExpirada } from "@/lib/timezone";

// ==========================================
// 1. BÚSQUEDA INTELIGENTE DE PRODUCTOS (POS)
// ==========================================
export async function searchPOSProduct(storeId: number, query: string, categoryId?: number) {
  try {
    const term = query.trim().toLowerCase();
    const searchWords = term ? term.split(' ').filter(w => w.length > 0) : [];

    // 0. Interceptor Inteligente para Pantallas Knijico (Prioridad Estricta en códigos de 13 dígitos o KNJ-)
    if (term) {
      const cleanTerm = query.trim();
      const isKnijico13With0 = /^000\d{10}$/.test(cleanTerm); // 13 dígitos empezando con 000 (etiqueta con error de imprenta)
      const isKnijico13With7 = /^7\d{12}$/.test(cleanTerm);   // 13 dígitos oficial empezando con 7
      const knjPrefixMatch = cleanTerm.match(/^knj[-']?(\d+)$/i); // Formato KNJ-266 o KNJ266

      if (isKnijico13With0 || isKnijico13With7 || knjPrefixMatch) {
        const idExtraido = isKnijico13With0 || isKnijico13With7
          ? parseInt(cleanTerm.substring(1), 10)
          : parseInt(knjPrefixMatch![1], 10);

        const codeWith7 = "7" + String(idExtraido).padStart(12, "0");
        const codeWith0 = String(idExtraido).padStart(13, "0");
        const codeKNJ = `KNJ-${idExtraido}`;

        const pantallaMatch = await prisma.inventario_Knijico.findFirst({
          where: {
            IdTienda: storeId,
            Pantalla: {
              OR: [
                { codigo_barras: codeWith7 },
                { codigo_barras: codeWith0 },
                { codigo_barras: codeKNJ },
                { codigo_barras: cleanTerm },
                { id_pantalla: idExtraido }
              ],
              AND: [{ OR: [{ eliminado: false }, { eliminado: null }] }]
            }
          },
          include: {
            Pantalla: {
              include: { Lote: true }
            }
          }
        });

        if (pantallaMatch) {
          return {
            success: true,
            data: [{
              type: 'knijico',
              id: pantallaMatch.id_pantalla,
              codigo: cleanTerm, // Para que el POSClient haga match exacto inmediato con lo que se escaneó
              codigo_oficial: pantallaMatch.Pantalla.codigo_barras || codeWith7,
              nombre: `[KNIJICO] ${pantallaMatch.Pantalla.modelo_equipo} (Lote: ${pantallaMatch.Pantalla.Lote?.nombre_lote || 'Global'}, Caja: ${pantallaMatch.numero_caja})`,
              precio_venta: Number(pantallaMatch.Pantalla.precio_cliente),
              precio_tecnico: Number(pantallaMatch.Pantalla.precio_tecnico),
              aplica_tecnico: true,
              stock: pantallaMatch.stock,
              costo: Number(pantallaMatch.Pantalla.precio_compra),
              es_regalia: false,
              aplica_regalia: false,
              es_servicio: false
            }]
          };
        }
      }
    }

    // 0.1 Búsqueda exacta de código de barras de Variante (o ID de formato VAR123)
    if (term) {
      const varIdMatch = term.match(/^var[-']?(\d+)$/i);
      const varIdNum = varIdMatch ? parseInt(varIdMatch[1], 10) : undefined;

      const varianteExacta = await prisma.productoVariantes.findFirst({
        where: {
          OR: [
            { codigo_barras: term },
            ...(varIdNum ? [{ id_variante: varIdNum }] : [])
          ],
          AND: [{ OR: [{ eliminado: false }, { eliminado: null }] }]
        },
        select: {
          id_producto: true,
          id_variante: true,
          codigo_barras: true,
          nombre_variante: true,
          eliminado: true,
          precio_venta: true,
          precio_tecnico: true,
          precio_compra: true,
          Producto: {
            select: {
              nombre_producto: true,
              precio_venta: true,
              precio_tecnico: true,
              aplica_precio_tecnico: true,
              precio_compra: true,
              es_regalia: true,
              es_servicio: true,
              eliminado: true,
              id_categoria: true,
              Categoria: {
                select: {
                  id_categoria: true,
                  aplica_regalia: true,
                  solicitar_identificador: true,
                  dias_garantia: true,
                  politicas_garantia: true
                }
              },
              InventarioTiendas: {
                where: { IdTienda: storeId },
                select: {
                  eliminado: true,
                  precio_compra: true,
                  precio_venta: true
                }
              }
            }
          },
          Inventarios: {
            where: { IdTienda: storeId },
            select: {
              precio_venta: true,
              precio_tecnico: true,
              precio_compra: true,
              stock: true
            }
          }
        }
      });

      const invTiendaPadre = varianteExacta?.Producto?.InventarioTiendas?.[0];
      const varianteEliminadaEnTienda =
        !varianteExacta ||
        varianteExacta.eliminado === true ||
        varianteExacta.Producto?.eliminado === true ||
        invTiendaPadre?.eliminado === true;

      if (varianteExacta && !varianteEliminadaEnTienda) {
        const invVar = varianteExacta.Inventarios?.[0];
        const varPrecioVenta =
          invVar?.precio_venta != null && Number(invVar.precio_venta) > 0
            ? Number(invVar.precio_venta)
            : (varianteExacta.precio_venta != null && Number(varianteExacta.precio_venta) > 0
                ? Number(varianteExacta.precio_venta)
                : Number(invTiendaPadre?.precio_venta ?? varianteExacta.Producto.precio_venta ?? 0));
        const varPrecioTecnico =
          invVar?.precio_tecnico != null && Number(invVar.precio_tecnico) > 0
            ? Number(invVar.precio_tecnico)
            : (varianteExacta.precio_tecnico != null && Number(varianteExacta.precio_tecnico) > 0
                ? Number(varianteExacta.precio_tecnico)
                : Number(varianteExacta.Producto.precio_tecnico || 0));
        const varCosto =
          invVar?.precio_compra != null && Number(invVar.precio_compra) > 0
            ? Number(invVar.precio_compra)
            : (varianteExacta.precio_compra != null && Number(varianteExacta.precio_compra) > 0
                ? Number(varianteExacta.precio_compra)
                : Number(invTiendaPadre?.precio_compra ?? varianteExacta.Producto.precio_compra ?? 0));

        return {
          success: true,
          data: [{
            type: 'variant',
            id: varianteExacta.id_producto,
            id_variante: varianteExacta.id_variante,
            codigo: varianteExacta.codigo_barras || `VAR${varianteExacta.id_variante}`,
            nombre: `${varianteExacta.Producto.nombre_producto} - ${varianteExacta.nombre_variante}`,
            precio_venta: Number.isFinite(varPrecioVenta) ? varPrecioVenta : 0,
            precio_tecnico: Number.isFinite(varPrecioTecnico) ? varPrecioTecnico : 0,
            aplica_tecnico: Boolean(varianteExacta.Producto.aplica_precio_tecnico),
            stock: Number(invVar?.stock || 0),
            costo: Number.isFinite(varCosto) ? varCosto : 0,
            es_regalia: Boolean(varianteExacta.Producto.es_regalia),
            aplica_regalia: Boolean(varianteExacta.Producto.Categoria?.aplica_regalia),
            es_servicio: Boolean(varianteExacta.Producto.es_servicio),
            solicitar_identificador: Boolean(varianteExacta.Producto.Categoria?.solicitar_identificador),
            dias_garantia: Number(varianteExacta.Producto.Categoria?.dias_garantia || 0),
            politicas_garantia_categoria: varianteExacta.Producto.Categoria?.politicas_garantia || '',
            categoria_id: varianteExacta.Producto.Categoria?.id_categoria || varianteExacta.Producto.id_categoria || null,
            es_variable: false // False para que el cliente lo inserte directo y no lance modal
          }]
        };
      }
    }

    // 1 y 2. Buscar en InventarioTiendas (Estándar) y Pantallas Knijico en PARALELO
    const idMatch = term.match(/^prd[-']?(\d+)$/i);
    const idNum = idMatch ? parseInt(idMatch[1], 10) : undefined;

    const [inventario, knijico] = await Promise.all([
      prisma.inventarioTiendas.findMany({
        where: {
          IdTienda: storeId,
          OR: [{ eliminado: false }, { eliminado: null }],
          Producto: {
            OR: [{ eliminado: false }, { eliminado: null }],
            ...(categoryId ? { id_categoria: categoryId } : {}),
            ...(searchWords.length > 0 ? {
              AND: searchWords.map(word => ({
                OR: [
                  { codigo_barras: { equals: term } },
                  { codigo_barras: { contains: word } },
                  { nombre_producto: { contains: word } },
                  ...(idNum ? [{ id_producto: idNum }] : [])
                ]
              }))
            } : {})
          }
        },
        select: {
          id_producto: true,
          stock: true,
          precio_venta: true,
          precio_compra: true,
          Producto: {
            select: {
              codigo_barras: true,
              nombre_producto: true,
              precio_venta: true,
              precio_tecnico: true,
              aplica_precio_tecnico: true,
              precio_compra: true,
              es_regalia: true,
              es_servicio: true,
              es_variable: true,
              Categoria: {
                select: {
                  id_categoria: true,
                  aplica_regalia: true,
                  solicitar_identificador: true,
                  dias_garantia: true,
                  politicas_garantia: true
                }
              },
              Variantes: {
                where: { OR: [{ eliminado: false }, { eliminado: null }] },
                select: {
                  id_variante: true,
                  codigo_barras: true,
                  nombre_variante: true,
                  precio_venta: true,
                  precio_tecnico: true,
                  precio_compra: true,
                  Inventarios: {
                    where: { IdTienda: storeId },
                    select: {
                      precio_venta: true,
                      precio_tecnico: true,
                      precio_compra: true,
                      stock: true
                    }
                  }
                }
              }
            }
          }
        },
        take: categoryId ? 40 : (term ? 15 : 30)
      }),
      prisma.inventario_Knijico.findMany({
        where: {
          IdTienda: storeId,
          Pantalla: {
            OR: [{ eliminado: false }, { eliminado: null }],
            ...(searchWords.length > 0 ? {
              AND: searchWords.map(word => {
                const isKnijico13_0 = /^000\d{10}$/.test(word);
                const wordWith7 = isKnijico13_0 ? '7' + word.substring(1) : undefined;
                const idNumWord = isKnijico13_0 ? parseInt(word, 10) : undefined;
                return {
                  OR: [
                    { codigo_barras: { equals: term } },
                    { codigo_barras: { equals: word } },
                    ...(wordWith7 ? [{ codigo_barras: { equals: wordWith7 } }] : []),
                    ...(idNumWord ? [{ id_pantalla: idNumWord }] : []),
                    { codigo_barras: { contains: word } },
                    { modelo_equipo: { contains: word } }
                  ]
                };
              })
            } : {})
          }
        },
        select: {
          id_pantalla: true,
          stock: true,
          numero_caja: true,
          Pantalla: {
            select: {
              codigo_barras: true,
              modelo_equipo: true,
              precio_cliente: true,
              precio_tecnico: true,
              precio_compra: true,
              Lote: {
                select: { nombre_lote: true }
              }
            }
          }
        },
        take: term ? 15 : 30
      })
    ]);

    const standardItems = inventario.map((inv: any) => ({
      type: 'standard',
      id: inv.id_producto,
      codigo: inv.Producto.codigo_barras,
      nombre: inv.Producto.nombre_producto,
      precio_venta: Number(inv.precio_venta ?? inv.Producto.precio_venta),
      precio_tecnico: Number(inv.Producto.precio_tecnico || 0),
      aplica_tecnico: inv.Producto.aplica_precio_tecnico,
      stock: inv.stock,
      costo: Number(inv.precio_compra ?? inv.Producto.precio_compra),
      es_regalia: inv.Producto.es_regalia || false,
      aplica_regalia: inv.Producto.Categoria?.aplica_regalia || false,
      es_servicio: inv.Producto.es_servicio || false,
      solicitar_identificador: inv.Producto.Categoria?.solicitar_identificador || false,
      dias_garantia: inv.Producto.Categoria?.dias_garantia || 0,
      politicas_garantia_categoria: inv.Producto.Categoria?.politicas_garantia || '',
      categoria_id: inv.Producto.Categoria?.id_categoria || null,
      es_variable: inv.Producto.es_variable || false,
      variantes: inv.Producto.Variantes?.map((v: any) => {
        const invVar = v.Inventarios?.[0] || v.Inventarios?.find((iv: any) => iv.IdTienda === storeId);
        const varPrecioVenta =
          invVar?.precio_venta != null && Number(invVar.precio_venta) > 0
            ? Number(invVar.precio_venta)
            : (v.precio_venta != null && Number(v.precio_venta) > 0
                ? Number(v.precio_venta)
                : Number(inv.precio_venta ?? inv.Producto.precio_venta ?? 0));
        const varPrecioTecnico =
          invVar?.precio_tecnico != null && Number(invVar.precio_tecnico) > 0
            ? Number(invVar.precio_tecnico)
            : (v.precio_tecnico != null && Number(v.precio_tecnico) > 0
                ? Number(v.precio_tecnico)
                : Number(inv.Producto.precio_tecnico || 0));
        const varCosto =
          invVar?.precio_compra != null && Number(invVar.precio_compra) > 0
            ? Number(invVar.precio_compra)
            : (v.precio_compra != null && Number(v.precio_compra) > 0
                ? Number(v.precio_compra)
                : Number(inv.precio_compra ?? inv.Producto.precio_compra ?? 0));
        return {
          id_variante: v.id_variante,
          codigo_barras: v.codigo_barras || `VAR${v.id_variante}`,
          nombre_variante: v.nombre_variante,
          precio_venta: Number.isFinite(varPrecioVenta) ? varPrecioVenta : 0,
          precio_tecnico: Number.isFinite(varPrecioTecnico) ? varPrecioTecnico : 0,
          costo: Number.isFinite(varCosto) ? varCosto : 0,
          stock: Number(invVar ? invVar.stock : 0)
        };
      }) || []
    }));

    const knijicoItems = knijico.map((k: any) => ({
      type: 'knijico',
      id: k.id_pantalla,
      codigo: k.Pantalla.codigo_barras,
      nombre: `[KNIJICO] ${k.Pantalla.modelo_equipo} (Lote: ${k.Pantalla.Lote?.nombre_lote || 'Global'}, Caja: ${k.numero_caja})`,
      precio_venta: Number(k.Pantalla.precio_cliente),
      precio_tecnico: Number(k.Pantalla.precio_tecnico),
      aplica_tecnico: true,
      stock: k.stock,
      costo: Number(k.Pantalla.precio_compra),
      es_regalia: false,
      aplica_regalia: false,
      es_servicio: false
    }));

    // Combinar y priorizar coincidencias exactas de código de barras
    const allItems = [...standardItems, ...knijicoItems];
    
    // 1. Si el término es exactamente un código de barras, ponlo primero
    // 2. Si un producto está agotado (stock <= 0), ponlo de último
    allItems.sort((a, b) => {
      // Regla 1: Coincidencia exacta de código
      if (a.codigo?.toLowerCase() === term && b.codigo?.toLowerCase() !== term) return -1;
      if (b.codigo?.toLowerCase() === term && a.codigo?.toLowerCase() !== term) return 1;
      
      // Regla 2: Productos agotados van al final
      const aStock = a.stock || 0;
      const bStock = b.stock || 0;
      
      if (aStock <= 0 && bStock > 0) return 1;
      if (bStock <= 0 && aStock > 0) return -1;
      
      return 0;
    });

    return { success: true, data: allItems };
  } catch (error: any) {
    console.error("Error buscar producto POS:", error);
    return { success: false, error: error?.message || "Error al buscar productos" };
  }
}

export async function searchRegalias(storeId: number, query: string = "") {
  try {
    const term = query.trim().toLowerCase();
    const searchWords = term ? term.split(' ').filter(w => w.length > 0) : [];

    const inventario = await prisma.inventarioTiendas.findMany({
      where: {
        IdTienda: storeId,
        OR: [{ eliminado: false }, { eliminado: null }],
        Producto: {
          OR: [
            { es_regalia: true },
            { Categoria: { es_regalia: true } }
          ],
          ...(searchWords.length > 0 ? {
            AND: searchWords.map(word => ({
              OR: [
                { codigo_barras: { equals: term } },
                { codigo_barras: { contains: word } },
                { nombre_producto: { contains: word } },
                { Categoria: { nombre_categoria: { contains: word } } }
              ]
            }))
          } : {})
        }
      },
      select: {
        id_producto: true,
        stock: true,
        precio_compra: true,
        precio_venta: true,
        Producto: {
          select: {
            codigo_barras: true,
            nombre_producto: true,
            precio_compra: true,
            Categoria: {
              select: {
                nombre_categoria: true
              }
            }
          }
        }
      },
      take: term ? 20 : 50
    });

    const items = inventario.map((inv: any) => ({
      type: 'standard',
      id: inv.id_producto,
      codigo: inv.Producto.codigo_barras,
      nombre: `[${inv.Producto.Categoria?.nombre_categoria || 'VAR'} - REGALÍA] ${inv.Producto.nombre_producto}`,
      categoria_nombre: inv.Producto.Categoria?.nombre_categoria || 'OTROS',
      precio_venta: 0,
      precio_tecnico: 0,
      aplica_tecnico: false,
      stock: inv.stock,
      costo: Number(inv.precio_compra ?? inv.Producto.precio_compra),
      es_regalia: true
    }));

    // Ordenar: primero los que tienen stock
    items.sort((a, b) => {
      const aStock = a.stock || 0;
      const bStock = b.stock || 0;
      if (aStock > 0 && bStock <= 0) return -1;
      if (bStock > 0 && aStock <= 0) return 1;
      return 0;
    });

    return { success: true, data: items };
  } catch (error) {
    return { success: false, error: "Error buscando regalías" };
  }
}


// ==========================================
// 2. BÚSQUEDA DE CLIENTES
// ==========================================
export async function searchPOSClients(query: string) {
  try {
    const term = query.trim().toLowerCase();
    const searchWords = term ? term.split(' ').filter(w => w.length > 0) : [];
    
    let baseClients = [];
    // Siempre retornar un consumidor final genérico como primera opción
    if (!term || "consumidor final".includes(term)) {
      baseClients.push({ type: 'cliente', id: 0, nombre: "Consumidor", apellido: "Final", identidad: "0000000000000" });
    }

    const [clientes, usuarios] = await Promise.all([
      prisma.clientes.findMany({
        where: {
          estado: 'Activo',
          ...(searchWords.length > 0 ? {
            AND: searchWords.map(word => ({
              OR: [
                { nombre: { contains: word } },
                { apellido: { contains: word } },
                { numero_identidad: { contains: word } }
              ]
            }))
          } : {})
        },
        select: {
          id_cliente: true,
          nombre: true,
          apellido: true,
          numero_identidad: true
        },
        take: term ? 10 : 20,
        orderBy: { id_cliente: 'desc' }
      }),
      prisma.usuarios.findMany({
        where: {
          estado: 'Activo',
          rol: { in: ['Tecnico', 'Vendedor', 'Administrador'] },
          ...(searchWords.length > 0 ? {
            AND: searchWords.map(word => ({
              usuario: { contains: word }
            }))
          } : {})
        },
        select: {
          id_usuario: true,
          usuario: true
        },
        take: term ? 10 : 20
      })
    ]);

    const mappedClientes = clientes.map((c: any) => ({
      type: 'cliente',
      id: c.id_cliente,
      nombre: c.nombre,
      apellido: c.apellido,
      identidad: c.numero_identidad
    }));

    const mappedUsuarios = usuarios.map((u: any) => ({
      type: 'usuario',
      id: u.id_usuario,
      nombre: u.usuario,
      apellido: '',
      identidad: u.usuario // mostramos el username como identidad
    }));

    return { success: true, data: [...baseClients, ...mappedClientes, ...mappedUsuarios] };
  } catch (error) {
    console.error("Error buscando clientes:", error);
    return { success: false, error: "Error al buscar clientes" };
  }
}

// ==========================================
// EDICIÓN RÁPIDA DE ÓRDENES EN POS
// ==========================================
export async function updateOrderTrabajoRealizado(id_orden: number, trabajo_realizado: string) {
  try {
    await prisma.ordenes_Reparacion.update({
      where: { id_orden },
      data: { trabajo_realizado }
    });
    return { success: true };
  } catch (error) {
    console.error("Error actualizando trabajo realizado:", error);
    return { success: false, error: "Error al actualizar la orden" };
  }
}


// ==========================================
// 3. ÓRDENES DE TALLER PENDIENTES
// ==========================================
export async function getPendingOrders(storeId: number) {
  try {
    const ordenes = await prisma.ordenes_Reparacion.findMany({
      where: {
        IdTienda: storeId,
        estado: { not: 'Entregado' },
        eliminado: false
      },
      select: {
        id_orden: true,
        problema_reportado: true,
        costo: true,
        estado: true,
        trabajo_realizado: true,
        Equipo: {
          select: {
            modelo: true,
            imei_serie: true,
            Marca: {
              select: {
                nombre_marca: true
              }
            },
            Cliente: {
              select: {
                id_cliente: true,
                nombre: true,
                apellido: true,
                numero_identidad: true,
                telefono: true
              }
            }
          }
        }
      },
      take: 50,
      orderBy: { id_orden: 'desc' }
    });

    // Mapear para incluir datos completos del cliente y equipo de la orden
    const data = ordenes.map((o: any) => {
      const marca = o.Equipo?.Marca?.nombre_marca || "";
      const modelo = o.Equipo?.modelo || "Equipo";
      const equipoCompleto =
        marca && !modelo.toUpperCase().startsWith(marca.toUpperCase())
          ? `${marca} ${modelo}`.trim()
          : modelo;
      return {
        id_orden: o.id_orden,
        equipo: equipoCompleto,
        imei_serie: o.Equipo?.imei_serie || "N/A",
        id_cliente: o.Equipo?.Cliente?.id_cliente || null,
        cliente: o.Equipo?.Cliente ? `${o.Equipo.Cliente.nombre} ${o.Equipo.Cliente.apellido}`.trim() : "Consumidor Final",
        clienteIdentidad: o.Equipo?.Cliente?.numero_identidad || "",
        clienteTelefono: o.Equipo?.Cliente?.telefono || "",
        problema: o.problema_reportado,
        costo: Number(o.costo),
        estado: o.estado,
        trabajo_realizado: o.trabajo_realizado
      };
    });

    return { success: true, data };
  } catch (error) {
    console.error("Error obteniendo órdenes pendientes:", error);
    return { success: false, error: "Error al obtener órdenes" };
  }
}


// Helper para dividir colecciones en lotes seguros (protección contra límite de 2100 parámetros en SQL Server)
function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

// ==========================================
// 4. PROCESAR VENTA (CHECKOUT)
// ==========================================
export async function processSale(data: {
  storeId: number;
  passwordFirma: string;
  clientId: number;
  clientType: 'cliente' | 'usuario';
  linkedOrderId: number | null;
  items: any[];
  total: number;
  paymentMethod: string;
  pagosMixtos?: {
    efectivo?: number;
    tarjeta?: number;
    transferencia?: number;
  };
}) {
  try {
    // 1. Autenticación ultra-rápida por PIN de cajero/vendedor (PC compartida)
    const cleanPin = data.passwordFirma ? data.passwordFirma.trim() : "";
    let usuarioFirmante = await prisma.usuarios.findFirst({
      where: { pin: cleanPin, estado: 'Activo' }
    });

    // Fallback de auto-migración para usuarios que aún no tienen PIN asignado en la BD
    if (!usuarioFirmante) {
      const todosLosUsuarios = await prisma.usuarios.findMany({
        where: { password_hash: { not: '' }, estado: 'Activo' }
      });
      for (const u of todosLosUsuarios) {
        if (u.password_hash && bcrypt.compareSync(cleanPin, u.password_hash)) {
          usuarioFirmante = u;
          prisma.usuarios.update({
            where: { id_usuario: u.id_usuario },
            data: { pin: cleanPin }
          }).catch(console.error);
          break;
        }
      }
    }

    if (!usuarioFirmante) {
      return { success: false, error: "PIN de autorización incorrecto." };
    }
    const userId = usuarioFirmante.id_usuario;

    // Verificar que haya una caja abierta
    const cajaActiva = await prisma.cajas.findFirst({
      where: { IdTienda: data.storeId, estado: "Abierta" }
    });

    if (!cajaActiva) {
      return { success: false, error: "No hay un turno de caja abierto. Vaya a 'Control de Caja' para aperturar la caja antes de vender." };
    }

    // Validar expiración con regla unificada UTC-6 Honduras / > 24 horas
    if (isCajaExpirada(cajaActiva.fecha_apertura)) {
      return { success: false, error: "Caja Expirada. El turno de caja actual pertenece a un día anterior o lleva más de 24 horas abierto. Vaya a 'Control de Caja' y realice el cierre antes de facturar." };
    }

    // Fetch Store Info for Receipt
    const tiendaInfo = await prisma.tiendas.findUnique({
      where: { IdTienda: data.storeId }
    });

    // Validar IMEIs de forma agrupada (Protección de latencia: 1 sola consulta batch en vez de N llamadas secuenciales)
    const imeisToCheck = data.items
      .map((item: any) => (item.imei ? item.imei.trim() : ''))
      .filter((imei: string) => imei.length > 0);

    if (imeisToCheck.length > 0) {
      // 1. Validar que no haya duplicados dentro del mismo carrito
      const imeiSet = new Set<string>();
      for (const imei of imeisToCheck) {
        if (imeiSet.has(imei)) {
          return { success: false, error: `El producto con IMEI ${imei} está duplicado en el mismo carrito.` };
        }
        imeiSet.add(imei);
      }

      // 2. Validar contra la BD en chunks seguros de 100
      const imeiChunks = chunkArray(imeisToCheck, 100);
      for (const chunk of imeiChunks) {
        const existingGarantia = await prisma.detalles_Venta.findFirst({
          where: { 
            imei: { in: chunk }, 
            dias_garantia: { gt: 0 },
            Venta: {
              estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] }
            }
          },
          select: { imei: true }
        });
        if (existingGarantia) {
          return { success: false, error: `El producto con IMEI ${existingGarantia.imei} ya tiene una póliza de garantía registrada en el sistema. No se permite duplicidad.` };
        }
      }
    }

    // Si hay una orden vinculada y no se asignó cliente, obtener el cliente de la orden
    let finalClientId = data.clientType === 'cliente' && data.clientId !== 0 ? data.clientId : null;
    let finalClientName: string | null = null;

    if (data.linkedOrderId) {
      const ordenInfo = await prisma.ordenes_Reparacion.findUnique({
        where: { id_orden: data.linkedOrderId },
        select: {
          Equipo: {
            select: {
              Cliente: {
                select: {
                  id_cliente: true,
                  nombre: true,
                  apellido: true
                }
              }
            }
          }
        }
      });
      if (ordenInfo?.Equipo?.Cliente) {
        if (!finalClientId) {
          finalClientId = ordenInfo.Equipo.Cliente.id_cliente;
        }
        finalClientName = `${ordenInfo.Equipo.Cliente.nombre} ${ordenInfo.Equipo.Cliente.apellido}`.trim();
      }
    }

    // Preprocesar costos para regalías (Transferir el costo de la regalía al producto principal)
    const itemsProcesados = data.items.map((item: any) => ({ ...item }));
    for (const item of itemsProcesados) {
      if (item.es_regalia && item.regalia_de_id) {
        const parent = itemsProcesados.find((p: any) => p.id_cart === item.regalia_de_id);
        if (parent) {
          parent.costo = (parent.costo || 0) + (item.costo || 0);
          item.costo = 0;
        }
      }
    }

    // Agrupar cantidades requeridas por producto / variante / knijico para validación y actualización en bloque
    const standardReqMap = new Map<number, { qty: number; nombre: string }>();
    const variantReqMap = new Map<number, { qty: number; nombre: string; id_producto?: number }>();
    const knijicoReqMap = new Map<number, { qty: number; nombre: string }>();

    for (const item of itemsProcesados) {
      if (item.type === 'standard' && item.id > 0 && !item.es_servicio) {
        const current = standardReqMap.get(item.id) || { qty: 0, nombre: item.nombre };
        current.qty += item.cantidad;
        standardReqMap.set(item.id, current);
      } else if (item.type === 'variant') {
        const varIdNum = Number(item.id_variante);
        if (!Number.isInteger(varIdNum) || varIdNum <= 0) {
          return { success: false, error: `Falta el identificador de variante para "${item.nombre}".` };
        }
        const current = variantReqMap.get(varIdNum) || { qty: 0, nombre: item.nombre, id_producto: item.id };
        current.qty += item.cantidad;
        variantReqMap.set(varIdNum, current);
      } else if (item.type === 'knijico' && item.id > 0) {
        const current = knijicoReqMap.get(item.id) || { qty: 0, nombre: item.nombre };
        current.qty += item.cantidad;
        knijicoReqMap.set(item.id, current);
      }
    }

    const result = await prisma.$transaction(async (tx: any) => {
      const fechaVenta = new Date();

      // 1. Crear Venta
      const nuevaVenta = await tx.ventas.create({
        data: {
          IdTienda: data.storeId,
          id_usuario: userId,
          id_cliente: finalClientId,
          fecha_venta: fechaVenta,
          metodo_pago: data.paymentMethod,
          total: data.total,
          id_caja: cajaActiva.id_caja
        }
      });

      // Si es al crédito, crear Prestamo, pero NO registrar entrada en caja
      if (data.paymentMethod === 'Credito') {
        await tx.prestamos.create({
           data: {
             IdTienda: data.storeId,
             id_usuario_deudor: data.clientType === 'usuario' ? data.clientId : null,
             id_cliente: data.clientType === 'cliente' && data.clientId !== 0 ? data.clientId : null,
             id_venta: nuevaVenta.id_venta,
             concepto: `Venta al crédito #${nuevaVenta.id_venta}`,
             total: data.total,
             saldo_pendiente: data.total,
             estado: 'Pendiente',
             id_usuario_registra: userId
           }
        });
      } else if (data.paymentMethod === 'Mixto') {
        // Desglose de pagos mixtos / divididos
        const efectivoIngresado = Math.max(0, Number(data.pagosMixtos?.efectivo) || 0);
        const tarjetaIngresado = Math.max(0, Number(data.pagosMixtos?.tarjeta) || 0);
        const transferenciaIngresado = Math.max(0, Number(data.pagosMixtos?.transferencia) || 0);

        const totalIngresado = efectivoIngresado + tarjetaIngresado + transferenciaIngresado;
        const cambio = Math.max(0, totalIngresado - data.total);

        // Si hay vuelto, se descuenta estrictamente del dinero en Efectivo (monto neto que queda en caja)
        const efectivoNeto = Math.max(0, efectivoIngresado - cambio);

        // 1. Movimiento para Efectivo: OMITIR ESTRICTAMENTE SI ES 0
        if (efectivoNeto > 0.009) {
          await tx.movimientos_Caja.create({
            data: {
              id_caja: cajaActiva.id_caja,
              id_usuario: userId,
              tipo: 'INGRESO',
              monto: efectivoNeto,
              concepto: `Venta POS #${nuevaVenta.id_venta} - Efectivo`
            }
          });
        }

        // 2. Movimiento para Tarjeta: OMITIR ESTRICTAMENTE SI ES 0
        if (tarjetaIngresado > 0.009) {
          await tx.movimientos_Caja.create({
            data: {
              id_caja: cajaActiva.id_caja,
              id_usuario: userId,
              tipo: 'INGRESO',
              monto: tarjetaIngresado,
              concepto: `Venta POS #${nuevaVenta.id_venta} - Tarjeta`
            }
          });
        }

        // 3. Movimiento para Transferencia: OMITIR ESTRICTAMENTE SI ES 0
        if (transferenciaIngresado > 0.009) {
          await tx.movimientos_Caja.create({
            data: {
              id_caja: cajaActiva.id_caja,
              id_usuario: userId,
              tipo: 'INGRESO',
              monto: transferenciaIngresado,
              concepto: `Venta POS #${nuevaVenta.id_venta} - Transferencia`
            }
          });
        }

        // Fallback defensivo: solo si ningún método aportó y el total es estrictamente mayor a 0
        if (efectivoNeto <= 0.009 && tarjetaIngresado <= 0.009 && transferenciaIngresado <= 0.009 && data.total > 0.009) {
          await tx.movimientos_Caja.create({
            data: {
              id_caja: cajaActiva.id_caja,
              id_usuario: userId,
              tipo: 'INGRESO',
              monto: data.total,
              concepto: `Venta POS #${nuevaVenta.id_venta} - Mixto`
            }
          });
        }
      } else if (data.total > 0.009) {
        // Registrar entrada en Movimientos de Caja si NO es crédito ni mixto (solo si total > 0)
        await tx.movimientos_Caja.create({
          data: {
            id_caja: cajaActiva.id_caja,
            id_usuario: userId,
            tipo: 'INGRESO',
            monto: data.total,
            concepto: `Venta POS #${nuevaVenta.id_venta} - ${data.paymentMethod}`
          }
        });
      }

      // 2. Cargar inventarios en bloque (Batch prefetch)
      const standardIds = Array.from(standardReqMap.keys());
      const variantIds = Array.from(variantReqMap.keys());
      const knijicoIds = Array.from(knijicoReqMap.keys());

      // Fetch standard stock
      let dbStandards: any[] = [];
      if (standardIds.length > 0) {
        for (const chunk of chunkArray(standardIds, 100)) {
          const rows = await tx.inventarioTiendas.findMany({
            where: { IdTienda: data.storeId, id_producto: { in: chunk } }
          });
          dbStandards = dbStandards.concat(rows);
        }
      }
      const dbStandardsMap = new Map(dbStandards.map((r: any) => [r.id_producto, r]));

      // Fetch variant stock
      let dbVariants: any[] = [];
      if (variantIds.length > 0) {
        for (const chunk of chunkArray(variantIds, 100)) {
          const rows = await tx.inventarioVariantes.findMany({
            where: { IdTienda: data.storeId, id_variante: { in: chunk } }
          });
          dbVariants = dbVariants.concat(rows);
        }
      }
      const dbVariantsMap = new Map(dbVariants.map((r: any) => [r.id_variante, r]));

      // Fetch knijico stock
      let dbKnijicos: any[] = [];
      if (knijicoIds.length > 0) {
        for (const chunk of chunkArray(knijicoIds, 100)) {
          const rows = await tx.inventario_Knijico.findMany({
            where: { IdTienda: data.storeId, id_pantalla: { in: chunk } }
          });
          dbKnijicos = dbKnijicos.concat(rows);
        }
      }
      const dbKnijicosMap = new Map(dbKnijicos.map((r: any) => [r.id_pantalla, r]));

      // 3. Validación atómica de stock en memoria (falla rápido antes de mutar la BD)
      for (const [prodId, req] of standardReqMap.entries()) {
        const inv = dbStandardsMap.get(prodId);
        if (!inv || inv.stock < req.qty) {
          throw new Error(`Stock insuficiente para "${req.nombre}". Stock disponible: ${inv?.stock ?? 0}, Solicitado: ${req.qty}`);
        }
      }
      for (const [varId, req] of variantReqMap.entries()) {
        const inv = dbVariantsMap.get(varId);
        if (!inv || inv.stock < req.qty) {
          throw new Error(`Stock insuficiente para variante "${req.nombre}". Stock disponible: ${inv?.stock ?? 0}, Solicitado: ${req.qty}`);
        }
      }
      for (const [panId, req] of knijicoReqMap.entries()) {
        const inv = dbKnijicosMap.get(panId);
        if (!inv || inv.stock < req.qty) {
          throw new Error(`Stock insuficiente para pantalla Knijico "${req.nombre}". Stock disponible: ${inv?.stock ?? 0}, Solicitado: ${req.qty}`);
        }
      }

      // 4. Actualización de inventario con ORDENAMIENTO DETERMINÍSTICO (Inmunidad contra Deadlocks)
      // Al ordenar por ID ascendente, todas las transacciones concurrentes adquieren bloqueos en el mismo orden exacto.
      standardIds.sort((a, b) => a - b);
      for (const prodId of standardIds) {
        const inv = dbStandardsMap.get(prodId);
        const req = standardReqMap.get(prodId)!;
        const nuevoStock = inv.stock - req.qty;
        await tx.inventarioTiendas.update({
          where: { IdInventario: inv.IdInventario },
          data: { stock: nuevoStock }
        });
        inv.stock = nuevoStock; // Actualizar copia local para el Kardex
      }

      variantIds.sort((a, b) => a - b);
      for (const varId of variantIds) {
        const inv = dbVariantsMap.get(varId);
        const req = variantReqMap.get(varId)!;
        const nuevoStock = inv.stock - req.qty;
        await tx.inventarioVariantes.update({
          where: { id_inventario_variante: inv.id_inventario_variante },
          data: { stock: nuevoStock }
        });
        inv.stock = nuevoStock;
      }

      knijicoIds.sort((a, b) => a - b);
      for (const panId of knijicoIds) {
        const inv = dbKnijicosMap.get(panId);
        const req = knijicoReqMap.get(panId)!;
        const nuevoStock = inv.stock - req.qty;
        await tx.inventario_Knijico.update({
          where: { id_inventario: inv.id_inventario },
          data: { stock: nuevoStock }
        });
        inv.stock = nuevoStock;
      }

      // 5. Inserción de Detalles de Venta en Chunks seguros (Protección contra límite de 2100 parámetros)
      const detailsData = itemsProcesados.map((item: any) => {
        if (item.type === 'service') {
          return {
            id_venta: nuevaVenta.id_venta,
            id_producto: null,
            id_variante: null,
            id_pantalla_knijico: null,
            descripcion: item.nombre,
            cantidad: 1,
            precio_unitario: item.precio_final,
            costo_unitario: item.costo || 0,
            subtotal: item.subtotal,
            imei: '',
            dias_garantia: 0
          };
        }
        return {
          id_venta: nuevaVenta.id_venta,
          id_producto: (item.type === 'standard' || item.type === 'variant') ? item.id : null, 
          id_variante: item.type === 'variant' && item.id_variante ? Number(item.id_variante) : null,
          id_pantalla_knijico: item.type === 'knijico' ? item.id : null,
          descripcion: item.type === 'knijico' ? `${item.nombre} [IDP:${item.id}]` : item.nombre,
          cantidad: item.cantidad,
          precio_unitario: item.precio_final,
          costo_unitario: item.costo || 0,
          subtotal: item.subtotal,
          imei: item.imei || '',
          dias_garantia: item.dias_garantia || 0
        };
      });

      // Lotes de 50 ítems (50 * 11 cols = 550 params, muy por debajo de los 2100 de SQL Server)
      for (const chunk of chunkArray(detailsData, 50)) {
        await tx.detalles_Venta.createMany({ data: chunk });
      }

      // Recuperar los IDs de detalles creados para la póliza de garantía en el frontend
      const createdDetailsDb = await tx.detalles_Venta.findMany({
        where: { id_venta: nuevaVenta.id_venta },
        select: { id_detalle: true, imei: true },
        orderBy: { id_detalle: 'asc' }
      });
      const createdDetails = itemsProcesados.map((item: any, idx: number) => ({
        cartId: item.id_cart,
        id_detalle: createdDetailsDb[idx]?.id_detalle
      }));

      // 6. Inserción de Kardex en Chunks seguros (50 ítems por lote = 400 params)
      // Rastreamos el stock restante de forma secuencial por ítem para soportar múltiples líneas del mismo producto en la misma venta
      const runningStandardStock = new Map<number, number>();
      for (const [prodId, inv] of dbStandardsMap.entries()) {
        const req = standardReqMap.get(prodId);
        runningStandardStock.set(prodId, (inv?.stock ?? 0) + (req?.qty ?? 0));
      }

      const runningVariantStock = new Map<number, number>();
      for (const [varId, inv] of dbVariantsMap.entries()) {
        const req = variantReqMap.get(varId);
        runningVariantStock.set(varId, (inv?.stock ?? 0) + (req?.qty ?? 0));
      }

      const runningKnijicoStock = new Map<number, number>();
      for (const [panId, inv] of dbKnijicosMap.entries()) {
        const req = knijicoReqMap.get(panId);
        runningKnijicoStock.set(panId, (inv?.stock ?? 0) + (req?.qty ?? 0));
      }

      const kardexEntries: any[] = [];
      for (const item of itemsProcesados) {
        if (item.type === 'standard' && item.id > 0 && !item.es_servicio) {
          const currentStock = runningStandardStock.get(item.id) ?? 0;
          const nextStock = currentStock - item.cantidad;
          runningStandardStock.set(item.id, nextStock);

          kardexEntries.push({
            IdTienda: data.storeId,
            id_producto: item.id,
            id_usuario: userId,
            fecha_movimiento: fechaVenta,
            tipo_movimiento: "SALIDA POR VENTA",
            cantidad: item.cantidad,
            stock_restante_despues: nextStock,
            referencia: `Venta POS #${nuevaVenta.id_venta}`
          });
        } else if (item.type === 'variant' && Number(item.id_variante) > 0) {
          const varIdNum = Number(item.id_variante);
          const currentStock = runningVariantStock.get(varIdNum) ?? 0;
          const nextStock = currentStock - item.cantidad;
          runningVariantStock.set(varIdNum, nextStock);

          kardexEntries.push({
            IdTienda: data.storeId,
            id_producto: item.id || null,
            id_variante: varIdNum,
            id_usuario: userId,
            fecha_movimiento: fechaVenta,
            tipo_movimiento: "SALIDA POR VENTA",
            cantidad: item.cantidad,
            stock_restante_despues: nextStock,
            referencia: `Venta POS #${nuevaVenta.id_venta}`
          });
        } else if (item.type === 'knijico' && item.id > 0) {
          const currentStock = runningKnijicoStock.get(item.id) ?? 0;
          const nextStock = currentStock - item.cantidad;
          runningKnijicoStock.set(item.id, nextStock);

          kardexEntries.push({
            IdTienda: data.storeId,
            id_pantalla: item.id,
            id_usuario: userId,
            fecha_movimiento: fechaVenta,
            tipo_movimiento: "SALIDA POR VENTA",
            cantidad: item.cantidad,
            stock_restante_despues: nextStock,
            referencia: `Venta POS #${nuevaVenta.id_venta}`
          });
        }
      }

      if (kardexEntries.length > 0) {
        for (const chunk of chunkArray(kardexEntries, 50)) {
          await tx.kardex.createMany({ data: chunk });
        }
      }

      // 7. Si hay orden vinculada, marcarla como entregada
      if (data.linkedOrderId) {
        await tx.ordenes_Reparacion.update({
          where: { id_orden: data.linkedOrderId },
          data: { 
            estado: 'Entregado',
            fecha_entrega: new Date(),
            id_usuario_entrega: userId
          }
        });
      }

      return { nuevaVenta, createdDetails };
    }, {
      maxWait: 10000, // 10 segundos de espera para conexión del pool
      timeout: 35000  // 35 segundos para transacciones masivas de alta latencia Contabo-Vercel
    });

    return { 
      success: true, 
      data: result,
      store: tiendaInfo,
      cashier: usuarioFirmante.usuario,
      clientName: finalClientName
    };

  } catch (error: any) {
    console.error("Error procesando venta:", error);
    return { success: false, error: error.message || "Error procesando la venta" };
  }
}

// ==========================================
// 5. BÚSQUEDA AVANZADA DE ÓRDENES (POS)
// ==========================================
export async function searchAllOrders(storeId: number, query: string) {
  try {
    const term = query.trim().toLowerCase();
    if (!term) return { success: true, data: [] };
    
    const searchWords = term.split(' ').filter(w => w.length > 0);

    const ordenes = await prisma.ordenes_Reparacion.findMany({
      where: {
        IdTienda: storeId,
        estado: { not: 'Entregado' }, // En el POS generalmente buscamos las no entregadas para cobrarlas
        eliminado: false,
        AND: searchWords.map(word => ({
          OR: [
            { id_orden: isNaN(Number(term)) ? undefined : Number(term) },
            { problema_reportado: { contains: word } },
            { trabajo_realizado: { contains: word } },
            {
              Equipo: {
                OR: [
                  { modelo: { contains: word } },
                  { imei_serie: { contains: word } },
                  {
                    Cliente: {
                      OR: [
                        { nombre: { contains: word } },
                        { apellido: { contains: word } },
                        { numero_identidad: { contains: word } }
                      ]
                    }
                  }
                ]
              }
            }
          ]
        }))
      },
      select: {
        id_orden: true,
        problema_reportado: true,
        costo: true,
        estado: true,
        trabajo_realizado: true,
        Equipo: {
          select: {
            modelo: true,
            imei_serie: true,
            Marca: {
              select: {
                nombre_marca: true
              }
            },
            Cliente: {
              select: {
                id_cliente: true,
                nombre: true,
                apellido: true,
                numero_identidad: true,
                telefono: true
              }
            }
          }
        }
      },
      take: 20
    });

    const data = ordenes.map((o: any) => {
      const marca = o.Equipo?.Marca?.nombre_marca || "";
      const modelo = o.Equipo?.modelo || "Equipo";
      const equipoCompleto =
        marca && !modelo.toUpperCase().startsWith(marca.toUpperCase())
          ? `${marca} ${modelo}`.trim()
          : modelo;
      return {
        id_orden: o.id_orden,
        equipo: equipoCompleto,
        imei_serie: o.Equipo?.imei_serie || "N/A",
        id_cliente: o.Equipo?.Cliente?.id_cliente || null,
        cliente: o.Equipo?.Cliente ? `${o.Equipo.Cliente.nombre} ${o.Equipo.Cliente.apellido}`.trim() : "Consumidor Final",
        clienteIdentidad: o.Equipo?.Cliente?.numero_identidad || "",
        clienteTelefono: o.Equipo?.Cliente?.telefono || "",
        problema: o.problema_reportado,
        costo: Number(o.costo),
        estado: o.estado,
        trabajo_realizado: o.trabajo_realizado
      };
    });

    return { success: true, data };
  } catch (error) {
    console.error("Error en búsqueda avanzada de órdenes:", error);
    return { success: false, error: "Error al buscar órdenes" };
  }
}


export async function verificarDisponibilidadIMEIs(imeis: string[]) {
  try {
    if (!imeis || imeis.length === 0) return { success: true };
    for (const imei of imeis) {
      if (!imei || imei.trim() === '') continue;
      const existingGarantia = await prisma.detalles_Venta.findFirst({
        where: { 
          imei: imei.trim(), 
          dias_garantia: { gt: 0 },
          Venta: {
            estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] }
          }
        }
      });
      if (existingGarantia) {
        return { success: false, error: `El producto con IMEI ${imei} ya tiene una póliza de garantía registrada en el sistema. No se permite duplicidad.` };
      }
    }
    return { success: true };
  } catch (error) {
    console.error('Error verificando IMEIs:', error);
    return { success: false, error: 'Error interno verificando IMEIs' };
  }
}

// ==========================================
// 8. OBTENER DATOS DE EMPRESA PARA TARJETA DE PRESENTACIÓN
// ==========================================
export async function getDatosEmpresaTarjeta(storeId?: number) {
  try {
    let tienda = null;
    if (storeId) {
      tienda = await prisma.tiendas.findUnique({
        where: { IdTienda: storeId }
      });
    }
    if (!tienda) {
      tienda = await prisma.tiendas.findFirst({
        where: { Estado: 'Activo' },
        orderBy: { IdTienda: 'asc' }
      });
    }

    const config = await prisma.configuracion_Empresa.findFirst();

    return {
      success: true,
      data: {
        nombre: tienda?.Nombre || config?.nombre_empresa || "SAIRTECH",
        telefono: tienda?.Telefono || config?.telefono || "",
        telefono_secundario: tienda?.telefono_secundario || "",
        correo: tienda?.correo_electronico || "",
        direccion: tienda?.Direccion || config?.direccion || "",
        propietario: tienda?.propietario || "",
        rtn: tienda?.rtn || config?.rtn || "",
        facebook: tienda?.facebook || "",
        instagram: tienda?.instagram || "",
        tiktok: tienda?.tiktok || "",
        servicios: [
          "Reparación de Celulares",
          "Venta de Celulares",
          "Reparación de Computadoras",
          "Instalación de Pantallas",
          "Baterías",
          "Venta de Accesorios"
        ]
      }
    };
  } catch (error: any) {
    console.error("Error al obtener datos de empresa para tarjeta:", error);
    return { success: false, error: error.message || "Error al obtener datos de empresa" };
  }
}

// ==========================================
// 9. GUARDAR CUENTA DE CLIENTE (POS)
// ==========================================
export async function guardarCuentaCliente(data: {
  storeId: number;
  clientId: number;
  plataforma: string;
  correo: string;
  password: string;
  passwordFirma: string;
  pin?: string;
  telefonoRecuperacion?: string;
  correoRecuperacion?: string;
  modeloDispositivo?: string;
  imeiSerie?: string;
  notas?: string;
}) {
  try {
    if (!data.passwordFirma || !data.passwordFirma.trim()) {
      return { success: false, error: "Debe ingresar su contraseña de usuario para autorizar la creación de la cuenta." };
    }

    // 1. Validar la contraseña de firma del usuario
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });
    
    let usuarioFirmante = null;
    for (const u of todosLosUsuarios) {
      if (u.password_hash && bcrypt.compareSync(data.passwordFirma.trim(), u.password_hash)) {
        usuarioFirmante = u;
        break;
      }
    }

    if (!usuarioFirmante) {
      return { success: false, error: "Contraseña de usuario incorrecta. Verifique sus credenciales para firmar el comprobante." };
    }

    const userId = usuarioFirmante.id_usuario;

    if (!data.clientId || data.clientId <= 0) {
      return { success: false, error: "Es obligatorio asociar la cuenta a un cliente registrado (o crear uno nuevo)." };
    }

    if (!data.correo || !data.correo.trim()) {
      return { success: false, error: "El correo electrónico es obligatorio." };
    }

    if (!data.password || !data.password.trim()) {
      return { success: false, error: "La contraseña es obligatoria." };
    }

    const cliente = await prisma.clientes.findUnique({
      where: { id_cliente: data.clientId }
    });

    if (!cliente) {
      return { success: false, error: "El cliente seleccionado no existe en el sistema." };
    }

    let tienda = null;
    if (data.storeId) {
      tienda = await prisma.tiendas.findUnique({
        where: { IdTienda: data.storeId }
      });
    }
    if (!tienda) {
      tienda = await prisma.tiendas.findFirst({
        where: { Estado: 'Activo' },
        orderBy: { IdTienda: 'asc' }
      });
    }

    const nuevaCuenta = await (prisma as any).cuentas_Clientes.create({
      data: {
        IdTienda: tienda?.IdTienda || 1,
        id_cliente: cliente.id_cliente,
        nombre_titular: `${cliente.nombre} ${cliente.apellido}`.trim(),
        telefono_contacto: cliente.telefono || data.telefonoRecuperacion?.trim() || null,
        plataforma: data.plataforma || "Google / Gmail",
        correo_usuario: data.correo.trim(),
        password_cuenta: data.password.trim(),
        pin_desbloqueo: data.pin?.trim() || null,
        telefono_recuperacion: data.telefonoRecuperacion?.trim() || cliente.telefono || null,
        correo_recuperacion: data.correoRecuperacion?.trim() || null,
        modelo_dispositivo: data.modeloDispositivo?.trim() || null,
        imei_serie: data.imeiSerie?.trim() || null,
        notas: data.notas?.trim() || null,
        fecha_creacion: new Date(),
        id_usuario_crea: userId
      }
    });

    return {
      success: true,
      data: nuevaCuenta,
      store: tienda,
      client: {
        id_cliente: cliente.id_cliente,
        nombre: `${cliente.nombre} ${cliente.apellido}`.trim(),
        telefono: cliente.telefono || "",
        numero_identidad: cliente.numero_identidad || ""
      },
      cashier: usuarioFirmante.usuario.toUpperCase()
    };
  } catch (error: any) {
    console.error("Error al registrar cuenta de cliente:", error);
    return { success: false, error: error.message || "Error al registrar la cuenta en el sistema" };
  }
}
