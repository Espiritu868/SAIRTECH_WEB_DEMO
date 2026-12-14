"use server";
import { prisma } from "@/lib/prisma";

export interface SugerenciaPedido {
  id_key: string;
  id_producto: number;
  id_variante?: number | null;
  is_variant?: boolean;
  nombre: string;
  codigo_barras: string | null;
  categoria: string;
  proveedor: string | null;
  precio_costo: number;
  stock_actual: number;
  stock_minimo: number;
  tasa_venta: "Alta" | "Media" | "Baja";
  sugerencia_pedir: number;
  ventas_mes: number;
}

export async function getSugerenciasPedido(idTienda: number): Promise<{ success: boolean; data?: SugerenciaPedido[]; error?: string }> {
  try {
    const storeId = Number(idTienda);
    const fecha30Dias = new Date();
    fecha30Dias.setDate(fecha30Dias.getDate() - 30);

    // 1. Ejecutar en paralelo: inventario estándar, inventario de variantes y ventas en lote (batch) de los últimos 30 días
    const [inventarioTiendas, inventarioVariantes, ventasGrouped] = await Promise.all([
      // Inventario estándar
      prisma.inventarioTiendas.findMany({
        where: {
          IdTienda: storeId,
          eliminado: false,
          stock_minimo: { gte: 0 }, // Omitir productos ignorados/ocultados (-1)
          Producto: {
            eliminado: false,
          }
        },
        include: {
          Producto: {
            include: {
              Categoria: true,
              Proveedor: true,
              Variantes: {
                where: { eliminado: false }
              }
            }
          }
        }
      }),

      // Inventario de variantes en la tienda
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
                  eliminado: false,
                  stock_minimo: { gte: 0 }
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
                  Proveedor: true,
                  InventarioTiendas: {
                    where: {
                      IdTienda: storeId,
                      eliminado: false
                    }
                  }
                }
              }
            }
          }
        }
      }),

      // Consulta BATCH única: Ventas de últimos 30 días por producto y variante
      prisma.kardex.groupBy({
        by: ['id_producto', 'id_variante'],
        _sum: { cantidad: true },
        where: {
          IdTienda: storeId,
          tipo_movimiento: "SALIDA POR VENTA",
          fecha_movimiento: { gte: fecha30Dias }
        }
      })
    ]);

    // 2. Mapear las ventas en O(1)
    const ventasMap = new Map<string, number>();
    for (const v of ventasGrouped) {
      const cant = v._sum.cantidad || 0;
      if (v.id_variante) {
        ventasMap.set(`v-${v.id_variante}`, cant);
      } else if (v.id_producto) {
        ventasMap.set(`p-${v.id_producto}`, cant);
      }
    }

    const sugerencias: SugerenciaPedido[] = [];

    // Helper para procesar y filtrar cada ítem
    const procesarItem = (
      idKey: string,
      idProducto: number,
      idVariante: number | null,
      isVariant: boolean,
      nombre: string,
      codigoBarras: string | null,
      categoria: string,
      proveedor: string | null,
      precioCosto: number,
      stockActual: number,
      stockMinimo: number,
      ventasMes: number
    ) => {
      // Regla de Negocio: Si el mínimo es 0 y no hay ventas, sugiere 0 (o se excluye de la lista)
      if (stockMinimo <= 0 && ventasMes <= 0) {
        return;
      }

      // Solo sugerir si el stock actual está por debajo o igual al mínimo, o si hay ventas registradas
      const esBajoStock = stockActual <= stockMinimo;
      if (!esBajoStock && ventasMes === 0) {
        return;
      }

      // Cálculo de Cantidad Sugerida
      let sugerencia = 0;
      if (stockMinimo > 0) {
        const deficit = Math.max(0, stockMinimo - stockActual);
        const bufferMin = Math.ceil(stockMinimo * 0.5);
        const bufferVentas = ventasMes > 0 ? Math.ceil(ventasMes * 0.5) : 0;
        sugerencia = Math.max(1, deficit + Math.max(bufferMin, bufferVentas));
      } else if (ventasMes > 0) {
        sugerencia = Math.max(1, ventasMes - stockActual);
      }

      if (sugerencia <= 0) return;

      // Determinar Tasa de Venta real
      let tasa_venta: "Alta" | "Media" | "Baja" = "Baja";
      if (ventasMes >= 5) tasa_venta = "Alta";
      else if (ventasMes >= 2) tasa_venta = "Media";

      sugerencias.push({
        id_key: idKey,
        id_producto: idProducto,
        id_variante: idVariante,
        is_variant: isVariant,
        nombre,
        codigo_barras: codigoBarras,
        categoria,
        proveedor,
        precio_costo: precioCosto,
        stock_actual: stockActual,
        stock_minimo: stockMinimo,
        tasa_venta,
        sugerencia_pedir: sugerencia,
        ventas_mes: ventasMes
      });
    };

    // 3. Procesar Productos Estándar (que no tienen variantes activas)
    for (const inv of inventarioTiendas) {
      const p = inv.Producto;
      const hasVariants = p.Variantes && p.Variantes.length > 0;
      if (hasVariants) continue; // Las variantes se procesan independientemente

      const stockActual = inv.stock ?? 0;
      const stockMinimo = inv.stock_minimo ?? 0;
      const ventasMes = ventasMap.get(`p-${p.id_producto}`) || 0;

      procesarItem(
        `p-${p.id_producto}`,
        p.id_producto,
        null,
        false,
        p.nombre_producto,
        p.codigo_barras || null,
        p.Categoria?.nombre_categoria || "Sin Categoría",
        p.Proveedor?.empresa || "Sin Proveedor",
        Number(p.precio_compra) || 0,
        stockActual,
        stockMinimo,
        ventasMes
      );
    }

    // 4. Procesar Variantes
    for (const iv of inventarioVariantes) {
      const v = iv.Variante;
      const p = v.Producto;
      const parentInv = p.InventarioTiendas?.[0];
      const stockActual = iv.stock ?? 0;
      const stockMinimo = parentInv?.stock_minimo ?? 0;
      const ventasMes = ventasMap.get(`v-${v.id_variante}`) || 0;

      procesarItem(
        `v-${v.id_variante}`,
        p.id_producto,
        v.id_variante,
        true,
        `${p.nombre_producto} - ${v.nombre_variante}`,
        v.codigo_barras || null,
        p.Categoria?.nombre_categoria || "Sin Categoría",
        p.Proveedor?.empresa || "Sin Proveedor",
        Number(v.precio_compra || p.precio_compra) || 0,
        stockActual,
        stockMinimo,
        ventasMes
      );
    }

    // Ordenar alfabéticamente
    sugerencias.sort((a, b) => a.nombre.localeCompare(b.nombre));

    return { success: true, data: sugerencias };
  } catch (error: any) {
    console.error("Error obteniendo sugerencias de pedido:", error);
    return { success: false, error: error.message };
  }
}

export async function ignorarProducto(idProducto: number, idTienda: number): Promise<{ success: boolean; error?: string }> {
  try {
    const inv = await prisma.inventarioTiendas.findFirst({
      where: { id_producto: idProducto, IdTienda: idTienda }
    });
    
    if (!inv) return { success: false, error: "Producto no encontrado en inventario" };
    
    await prisma.inventarioTiendas.update({
      where: { IdInventario: inv.IdInventario },
      data: { stock_minimo: -1 }
    });
    
    return { success: true };
  } catch (error: any) {
    console.error("Error ignorando producto:", error);
    return { success: false, error: error.message };
  }
}
