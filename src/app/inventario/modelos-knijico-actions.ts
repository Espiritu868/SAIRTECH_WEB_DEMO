"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { deducirMarcaYCalidad } from "./knijico-utils";
import { getHNDaysAgoStart } from "@/lib/timezone";

export interface ResumenModeloKnijico {
  id_modelo_base: number;
  nombre_oficial: string;
  marca: string;
  calidad: string;
  stock_minimo_alerta: number;
  stock_total: number;
  ventas_30dias: number;
  sugerencia_pedir: number;
  desglose: {
    id_pantalla: number;
    nombre_pantalla: string;
    codigo_barras: string;
    lote_nombre: string;
    numero_caja: number;
    stock: number;
    tienda_nombre?: string;
    precio_compra: number;
    precio_cliente: number;
    precio_tecnico: number;
    eliminado: boolean;
  }[];
}

/**
 * Obtiene el resumen consolidado de pantallas agrupadas por su Modelo Maestro Oficial.
 * Suma existencias de todos los lotes y cajas.
 */
export async function getResumenConsolidadoKnijico(idTienda?: number): Promise<{ success: boolean; data?: ResumenModeloKnijico[]; error?: string }> {
  try {
    const storeFilter = idTienda ? { IdTienda: idTienda } : {};

    // 1. Obtener todos los modelos maestros activos
    const modelos = await prisma.modelos_Knijico.findMany({
      where: { activo: true },
      include: {
        Pantallas: {
          include: {
            Lote: { select: { nombre_lote: true } },
            Inventarios: {
              where: storeFilter,
              include: { Tienda: { select: { Nombre: true } } }
            }
          }
        }
      },
      orderBy: [
        { marca: "asc" },
        { nombre_oficial: "asc" }
      ]
    });

    // 2. Fecha de los últimos 30 días en hora local de Honduras (UTC-6) para calcular salidas/ventas
    const fecha30Dias = getHNDaysAgoStart(30);

    // Obtener movimientos de salida de Kardex para todas las pantallas Knijico en los últimos 30 días
    const kardexSalidas = await prisma.kardex.groupBy({
      by: ['id_pantalla'],
      _sum: { cantidad: true },
      where: {
        id_pantalla: { not: null },
        tipo_movimiento: { in: ['Salida', 'SALIDA', 'EGRESO', 'Venta', 'SALIDA POR VENTA', 'SALIDA_VENTA'] },
        fecha_movimiento: { gte: fecha30Dias },
        ...(idTienda ? { IdTienda: idTienda } : {})
      }
    });

    const salidasPorPantalla = new Map<number, number>();
    kardexSalidas.forEach(k => {
      if (k.id_pantalla) {
        salidasPorPantalla.set(k.id_pantalla, k._sum.cantidad || 0);
      }
    });

    // 3. Mapear y consolidar cada modelo maestro
    const data: ResumenModeloKnijico[] = modelos.map(m => {
      let stockTotal = 0;
      let ventasTotal30d = 0;
      const desglose: ResumenModeloKnijico['desglose'] = [];

      m.Pantallas.forEach(p => {
        // Sumar ventas asociadas a esta pantalla
        const ventasP = salidasPorPantalla.get(p.id_pantalla) || 0;
        ventasTotal30d += ventasP;

        // Sumar existencias de cada inventario en tienda
        p.Inventarios.forEach(inv => {
          stockTotal += inv.stock || 0;
          desglose.push({
            id_pantalla: p.id_pantalla,
            nombre_pantalla: p.modelo_equipo,
            codigo_barras: p.codigo_barras || `KNJ-${p.id_pantalla}`,
            lote_nombre: p.Lote?.nombre_lote || "Sin Lote",
            numero_caja: inv.numero_caja || 1,
            stock: inv.stock || 0,
            tienda_nombre: inv.Tienda?.Nombre,
            precio_compra: Number(p.precio_compra || 0),
            precio_cliente: Number(p.precio_cliente || 0),
            precio_tecnico: Number(p.precio_tecnico || 0),
            eliminado: !!p.eliminado
          });
        });
      });

      // Cálculo de sugerencia inteligente para el pedido:
      // Si tiene ventas recientes, sugerir cubrir ventas del mes + margen, menos lo que ya tiene.
      // Si no tiene ventas registradas pero el stock está agotado o por debajo del mínimo, sugerir el mínimo.
      let sugerencia = 0;
      if (ventasTotal30d > 0) {
        sugerencia = Math.max(0, ventasTotal30d - stockTotal);
      } else if (stockTotal <= m.stock_minimo_alerta) {
        sugerencia = Math.max(0, (m.stock_minimo_alerta * 2) - stockTotal);
      }

      return {
        id_modelo_base: m.id_modelo_base,
        nombre_oficial: m.nombre_oficial,
        marca: m.marca || "Otras",
        calidad: m.calidad || "Estándar",
        stock_minimo_alerta: m.stock_minimo_alerta,
        stock_total: stockTotal,
        ventas_30dias: ventasTotal30d,
        sugerencia_pedir: sugerencia,
        desglose
      };
    });

    return { success: true, data };
  } catch (error: any) {
    console.error("Error getResumenConsolidadoKnijico:", error);
    return { success: false, error: error?.message || "Error al obtener resumen consolidado" };
  }
}

/**
 * Obtiene lista simple de modelos maestros para autocompletar en modales.
 */
export async function getModelosMaestrosSimple() {
  try {
    const data = await prisma.modelos_Knijico.findMany({
      where: { activo: true },
      select: {
        id_modelo_base: true,
        nombre_oficial: true,
        marca: true,
        calidad: true
      },
      orderBy: { nombre_oficial: "asc" }
    });
    return { success: true, data };
  } catch (error: any) {
    return { success: false, data: [] };
  }
}


/**
 * Resuelve o crea un Modelo Maestro Oficial (Padre) para cualquier pantalla.
 * Garantiza que ninguna pantalla quede huérfana de padre.
 */
export async function resolverOAsignarPadreKnijico(modeloTexto: string, marcaCustom?: string, calidadCustom?: string) {
  try {
    const raw = (modeloTexto || "").trim();
    if (!raw) throw new Error("El modelo de pantalla no puede estar vacío");

    // Limpiar prefijos comunes como 'LCD', 'PANTALLA', 'KNIJICO'
    let limpio = raw
      .replace(/^LCD\s+KNIJICO\s+/i, "")
      .replace(/^PANTALLA\s+KNIJICO\s+/i, "")
      .replace(/^LCD\s+/i, "")
      .replace(/^PANTALLA\s+/i, "")
      .replace(/^KNIJICO\s+/i, "")
      .trim()
      .toUpperCase();

    if (!limpio) limpio = raw.toUpperCase();

    // 1. Intentar coincidencia exacta con modelos activos
    let padre = await prisma.modelos_Knijico.findFirst({
      where: {
        activo: true,
        nombre_oficial: { equals: limpio }
      }
    });

    // 2. Si no hay coincidencia exacta, buscar si coincide parcialmente
    if (!padre) {
      padre = await prisma.modelos_Knijico.findFirst({
        where: {
          activo: true,
          OR: [
            { nombre_oficial: { contains: limpio } },
            { nombre_oficial: limpio }
          ]
        }
      });
    }

    // 3. Si sigue sin existir, deducir metadatos y CREAR automáticamente el Producto Padre
    if (!padre) {
      const { marca, calidad } = deducirMarcaYCalidad(limpio);
      padre = await prisma.modelos_Knijico.create({
        data: {
          nombre_oficial: limpio,
          marca: marcaCustom?.trim() || marca,
          calidad: calidadCustom?.trim() || calidad,
          stock_minimo_alerta: 2,
          activo: true
        }
      });
    }

    return { success: true, padre };
  } catch (error: any) {
    console.error("Error resolverOAsignarPadreKnijico:", error);
    return { success: false, error: error?.message || "Error al resolver padre" };
  }
}

/**
 * Permite cambiar o reasignar el modelo maestro oficial (Padre) a una pantalla existente en un lote.
 */
export async function asignarModeloBaseAPantalla(idPantalla: number, idModeloBase: number) {
  try {
    await prisma.pantallas_Knijico.update({
      where: { id_pantalla: idPantalla },
      data: { id_modelo_base: idModeloBase }
    });
    revalidatePath("/inventario");
    return { success: true };
  } catch (error: any) {
    console.error("Error asignarModeloBaseAPantalla:", error);
    return { success: false, error: error?.message || "Error al asignar modelo base" };
  }
}

/**
 * Convierte una pantalla en un nuevo Padre independiente en el catálogo maestro.
 */
export async function convertirEnNuevoPadre(idPantalla: number, nombreOficial: string, marca?: string, calidad?: string) {
  try {
    const limpio = nombreOficial.trim().toUpperCase();
    if (!limpio) return { success: false, error: "El nombre del nuevo padre no puede estar vacío" };

    const { marca: marcaDeducida, calidad: calidadDeducida } = deducirMarcaYCalidad(limpio);

    // Buscar si ya existe activo
    let padre = await prisma.modelos_Knijico.findFirst({
      where: { nombre_oficial: limpio, activo: true }
    });

    if (!padre) {
      padre = await prisma.modelos_Knijico.create({
        data: {
          nombre_oficial: limpio,
          marca: marca?.trim() || marcaDeducida,
          calidad: calidad?.trim() || calidadDeducida,
          stock_minimo_alerta: 2,
          activo: true
        }
      });
    }

    // Vincular la pantalla a este padre
    await prisma.pantallas_Knijico.update({
      where: { id_pantalla: idPantalla },
      data: { id_modelo_base: padre.id_modelo_base }
    });

    revalidatePath("/inventario");
    return { success: true, data: padre };
  } catch (error: any) {
    console.error("Error convertirEnNuevoPadre:", error);
    return { success: false, error: error?.message || "Error al convertir en nuevo padre" };
  }
}

/**
 * Fusiona dos modelos maestros (Merge de Padres).
 * Mueve todas las pantallas hijas del padre secundario hacia el padre principal, y desactiva el secundario.
 */
export async function fusionarModelosPadresKnijico(
  idPadrePrincipal: number, 
  idPadreSecundario: number
): Promise<{ success: boolean; pantallasTransferidas?: number; mensaje?: string; error?: string }> {
  try {
    if (idPadrePrincipal === idPadreSecundario) {
      return { success: false, error: "No puedes fusionar un modelo padre con sí mismo." };
    }

    const [padrePrincipal, padreSecundario] = await Promise.all([
      prisma.modelos_Knijico.findUnique({ where: { id_modelo_base: idPadrePrincipal } }),
      prisma.modelos_Knijico.findUnique({ where: { id_modelo_base: idPadreSecundario } })
    ]);

    if (!padrePrincipal) return { success: false, error: "El modelo padre principal no existe." };
    if (!padreSecundario) return { success: false, error: "El modelo a absorber no existe." };

    return await prisma.$transaction(async (tx) => {
      // 1. Transferir todas las pantallas asignadas al secundario hacia el principal
      const updateResult = await tx.pantallas_Knijico.updateMany({
        where: { id_modelo_base: idPadreSecundario },
        data: { id_modelo_base: idPadrePrincipal }
      });

      // 2. Desactivar el modelo secundario para que no vuelva a aparecer en listados
      await tx.modelos_Knijico.update({
        where: { id_modelo_base: idPadreSecundario },
        data: { activo: false }
      });

      revalidatePath("/inventario");
      return {
        success: true,
        pantallasTransferidas: updateResult.count,
        mensaje: `Se fusionaron con éxito. ${updateResult.count} pantalla(s) transferidas a "${padrePrincipal.nombre_oficial}".`
      };
    });
  } catch (error: any) {
    console.error("Error fusionarModelosPadresKnijico:", error);
    return { success: false, error: error?.message || "Error al fusionar modelos maestros" };
  }
}

/**
 * Fusiona MÚLTIPLES modelos padres secundarios dentro de un modelo padre principal en una sola transacción.
 */
export async function fusionarMultiplesPadresKnijico(
  idPadrePrincipal: number,
  idsPadresSecundarios: number[]
): Promise<{ success: boolean; pantallasTransferidas?: number; modelosAbsorbidos?: number; mensaje?: string; error?: string }> {
  try {
    const idsValidos = idsPadresSecundarios.filter(id => id !== idPadrePrincipal);
    if (idsValidos.length === 0) {
      return { success: false, error: "Seleccione al menos un modelo secundario a absorber distinto del principal." };
    }

    const padrePrincipal = await prisma.modelos_Knijico.findUnique({
      where: { id_modelo_base: idPadrePrincipal }
    });
    if (!padrePrincipal) return { success: false, error: "El modelo padre principal no existe." };

    return await prisma.$transaction(async (tx) => {
      // 1. Transferir todas las pantallas asignadas a cualquiera de los secundarios hacia el principal
      const updateResult = await tx.pantallas_Knijico.updateMany({
        where: { id_modelo_base: { in: idsValidos } },
        data: { id_modelo_base: idPadrePrincipal }
      });

      // 2. Desactivar todos los modelos secundarios
      await tx.modelos_Knijico.updateMany({
        where: { id_modelo_base: { in: idsValidos } },
        data: { activo: false }
      });

      revalidatePath("/inventario");
      return {
        success: true,
        pantallasTransferidas: updateResult.count,
        modelosAbsorbidos: idsValidos.length,
        mensaje: `¡Fusión masiva completada! Se absorbieron ${idsValidos.length} modelo(s) y ${updateResult.count} pantalla(s) física(s) se vincularon a "${padrePrincipal.nombre_oficial}".`
      };
    });
  } catch (error: any) {
    console.error("Error fusionarMultiplesPadresKnijico:", error);
    return { success: false, error: error?.message || "Error al fusionar modelos en lote" };
  }
}

/**
 * Asigna en lote un Modelo Padre a múltiples pantallas físicas a la vez.
 */
export async function asignarPadreEnLote(idPantallas: number[], idModeloBase: number) {
  try {
    if (!idPantallas || idPantallas.length === 0) {
      return { success: false, error: "No se seleccionaron pantallas" };
    }
    await prisma.pantallas_Knijico.updateMany({
      where: { id_pantalla: { in: idPantallas } },
      data: { id_modelo_base: idModeloBase }
    });
    revalidatePath("/inventario");
    return { success: true, count: idPantallas.length };
  } catch (error: any) {
    console.error("Error asignarPadreEnLote:", error);
    return { success: false, error: error?.message || "Error al asignar padre en lote" };
  }
}

/**
 * Escanea todas las pantallas sin modelo base asignado (huérfanas) y les asigna/crea su padre automáticamente.
 */
export async function autoAgruparPantallasHuerfanas() {
  try {
    const huerfanas = await prisma.pantallas_Knijico.findMany({
      where: {
        OR: [
          { id_modelo_base: null },
          { ModeloBase: { activo: false } }
        ]
      }
    });

    if (huerfanas.length === 0) {
      return { success: true, count: 0, mensaje: "Todas las pantallas ya tienen un Padre asignado correctamente." };
    }

    let agrupadas = 0;
    for (const p of huerfanas) {
      const res = await resolverOAsignarPadreKnijico(p.modelo_equipo);
      if (res.success && res.padre) {
        await prisma.pantallas_Knijico.update({
          where: { id_pantalla: p.id_pantalla },
          data: { id_modelo_base: res.padre.id_modelo_base }
        });
        agrupadas++;
      }
    }

    revalidatePath("/inventario");
    return {
      success: true,
      count: agrupadas,
      mensaje: `¡Auto-agrupación completada! Se asignó un Padre Oficial a ${agrupadas} pantalla(s).`
    };
  } catch (error: any) {
    console.error("Error autoAgruparPantallasHuerfanas:", error);
    return { success: false, error: error?.message || "Error en auto-agrupación" };
  }
}

/**
 * Crea un nuevo Modelo Maestro Oficial en el catálogo.
 */
export async function crearModeloMaestro(data: {
  nombre_oficial: string;
  marca?: string;
  calidad?: string;
  stock_minimo?: number;
}) {
  try {
    const nuevo = await prisma.modelos_Knijico.create({
      data: {
        nombre_oficial: data.nombre_oficial.trim().toUpperCase(),
        marca: data.marca?.trim() || "Otras",
        calidad: data.calidad?.trim() || "Estándar",
        stock_minimo_alerta: data.stock_minimo ?? 2,
        activo: true
      }
    });
    revalidatePath("/inventario");
    return { success: true, data: nuevo };
  } catch (error: any) {
    if (error?.code === "P2002") {
      return { success: false, error: "Ya existe un modelo oficial con este nombre exacto." };
    }
    return { success: false, error: error?.message || "Error al crear modelo oficial" };
  }
}
