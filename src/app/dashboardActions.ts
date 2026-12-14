"use server";

import { prisma } from "@/lib/prisma";
import { unstable_noStore as noStore } from "next/cache";

/**
 * Helper canónico para calcular los rangos de fecha en hora local de Honduras (America/Tegucigalpa, UTC-6).
 * En la base de datos (SQL Server / Prisma), las fechas se guardan en UTC.
 * 00:00:00 HN = 06:00:00 UTC de ese día.
 * 23:59:59.999 HN = 05:59:59.999 UTC del día siguiente.
 */
function getHondurasDateRanges() {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Tegucigalpa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = formatter.formatToParts(now);
  const getPart = (type: string) => parts.find(p => p.type === type)?.value;
  const y = parseInt(getPart('year')!);
  const m = parseInt(getPart('month')!) - 1; // 0-indexed
  const d = parseInt(getPart('day')!);

  // Hoy en Honduras (00:00:00 a 23:59:59.999 HN)
  const startOfDay = new Date(Date.UTC(y, m, d, 6, 0, 0, 0));
  const endOfDay = new Date(Date.UTC(y, m, d + 1, 5, 59, 59, 999));

  // Inicio de este mes (Día 1 a las 00:00:00 HN)
  const startOfMonth = new Date(Date.UTC(y, m, 1, 6, 0, 0, 0));

  // Mes anterior
  const prevM = m === 0 ? 11 : m - 1;
  const prevY = m === 0 ? y - 1 : y;
  const startOfPrevMonth = new Date(Date.UTC(prevY, prevM, 1, 6, 0, 0, 0));
  const prevMonthTotalDays = new Date(Date.UTC(prevY, prevM + 1, 0)).getUTCDate();
  const endOfPrevMonth = new Date(Date.UTC(prevY, prevM, prevMonthTotalDays + 1, 5, 59, 59, 999));

  return {
    y, m, d,
    startOfDay,
    endOfDay,
    startOfMonth,
    startOfPrevMonth,
    endOfPrevMonth
  };
}

export async function getDashboardStats(storeId: number) {
  try {
    noStore();
    const { startOfDay, endOfDay, startOfMonth, startOfPrevMonth, endOfPrevMonth } = getHondurasDateRanges();

    // 1. Ejecución paralela de agregaciones SQL de alto rendimiento (Cero descargas masivas a Node.js)
    const [
      ventasTotalesResult,
      ventasLiquidasResult,
      abonosHoyResult,
      gananciaHoyResult,
      gananciaMesResult,
      equiposTaller,
      stockBajoResult,
      topProductoQuery,
      ventasEsteMesResult,
      abonosEsteMesResult,
      ventasMesAnteriorResult,
      abonosMesAnteriorResult,
      topEmpleadoQuery
    ] = await Promise.all([
      // 1.1 Facturación Total Hoy (Contado + Crédito + Mixto, excluyendo anuladas)
      prisma.ventas.aggregate({
        where: {
          IdTienda: storeId,
          estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] },
          fecha_venta: { gte: startOfDay, lte: endOfDay }
        },
        _sum: { total: true }
      }),

      // 1.2 Ventas Líquidas Hoy (Contado y Mixto, excluyendo Crédito)
      prisma.ventas.aggregate({
        where: {
          IdTienda: storeId,
          estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] },
          metodo_pago: { notIn: ["Credito", "Crédito"] },
          fecha_venta: { gte: startOfDay, lte: endOfDay }
        },
        _sum: { total: true }
      }),

      // 1.3 Abonos Cobrados Hoy
      prisma.abonos_Prestamo.aggregate({
        where: {
          Prestamo: { IdTienda: storeId },
          fecha: { gte: startOfDay, lte: endOfDay }
        },
        _sum: { monto: true }
      }),

      // 1.4 Ganancia Global Hoy con Contingencia COALESCE (dv.costo_unitario -> catalogo -> 0)
      prisma.$queryRaw<{ ganancia_total: number }[]>`
        SELECT 
          ISNULL(SUM((
            CAST(dv.precio_unitario AS FLOAT) - 
            COALESCE(
              NULLIF(CAST(dv.costo_unitario AS FLOAT), 0),
              CAST(pv.precio_compra AS FLOAT),
              CAST(pk.precio_compra AS FLOAT),
              CAST(prod.precio_compra AS FLOAT),
              0
            )
          ) * dv.cantidad), 0) AS ganancia_total
        FROM Detalles_Venta dv
        INNER JOIN Ventas v ON dv.id_venta = v.id_venta
        LEFT JOIN Productos prod ON dv.id_producto = prod.id_producto
        LEFT JOIN ProductoVariantes pv ON dv.id_variante = pv.id_variante
        LEFT JOIN Pantallas_Knijico pk ON dv.id_pantalla_knijico = pk.id_pantalla
        WHERE v.IdTienda = ${storeId}
          AND v.estado NOT IN ('Anulada', 'Anulado', 'ANULADA', 'Cancelada')
          AND v.fecha_venta >= ${startOfDay} AND v.fecha_venta <= ${endOfDay}
      `,

      // 1.5 Ganancia Global Este Mes con Contingencia COALESCE
      prisma.$queryRaw<{ ganancia_total: number }[]>`
        SELECT 
          ISNULL(SUM((
            CAST(dv.precio_unitario AS FLOAT) - 
            COALESCE(
              NULLIF(CAST(dv.costo_unitario AS FLOAT), 0),
              CAST(pv.precio_compra AS FLOAT),
              CAST(pk.precio_compra AS FLOAT),
              CAST(prod.precio_compra AS FLOAT),
              0
            )
          ) * dv.cantidad), 0) AS ganancia_total
        FROM Detalles_Venta dv
        INNER JOIN Ventas v ON dv.id_venta = v.id_venta
        LEFT JOIN Productos prod ON dv.id_producto = prod.id_producto
        LEFT JOIN ProductoVariantes pv ON dv.id_variante = pv.id_variante
        LEFT JOIN Pantallas_Knijico pk ON dv.id_pantalla_knijico = pk.id_pantalla
        WHERE v.IdTienda = ${storeId}
          AND v.estado NOT IN ('Anulada', 'Anulado', 'ANULADA', 'Cancelada')
          AND v.fecha_venta >= ${startOfMonth}
      `,

      // 1.6 Equipos en Taller (Pendientes de entrega)
      prisma.ordenes_Reparacion.count({
        where: {
          IdTienda: storeId,
          estado: { not: "Entregado" },
          eliminado: false
        }
      }),

      // 1.7 Conteo de Stock Bajo directo en motor SQL (Cero findMany a RAM)
      prisma.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*) AS total
        FROM InventarioTiendas it
        INNER JOIN Productos p ON it.id_producto = p.id_producto
        WHERE it.IdTienda = ${storeId} 
          AND (it.eliminado = 0 OR it.eliminado IS NULL)
          AND (p.eliminado = 0 OR p.eliminado IS NULL)
          AND (p.es_servicio = 0 OR p.es_servicio IS NULL)
          AND it.stock <= it.stock_minimo
      `,

      // 1.8 Top Producto del Mes universal por descripción (Cubre estándar, variantes, Knijico y servicios)
      prisma.$queryRaw<{ nombre: string; cantidad: number }[]>`
        SELECT TOP 1 
          dv.descripcion AS nombre, 
          SUM(dv.cantidad) AS cantidad 
        FROM Detalles_Venta dv 
        INNER JOIN Ventas v ON dv.id_venta = v.id_venta 
        WHERE v.IdTienda = ${storeId} 
          AND v.estado NOT IN ('Anulada', 'Anulado', 'ANULADA', 'Cancelada') 
          AND v.fecha_venta >= ${startOfMonth}
        GROUP BY dv.descripcion 
        ORDER BY SUM(dv.cantidad) DESC
      `,

      // 1.9 Comparativas Mensuales
      prisma.ventas.aggregate({
        where: {
          IdTienda: storeId,
          estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] },
          metodo_pago: { notIn: ["Credito", "Crédito"] },
          fecha_venta: { gte: startOfMonth }
        },
        _sum: { total: true }
      }),
      prisma.abonos_Prestamo.aggregate({
        where: {
          Prestamo: { IdTienda: storeId },
          fecha: { gte: startOfMonth }
        },
        _sum: { monto: true }
      }),
      prisma.ventas.aggregate({
        where: {
          IdTienda: storeId,
          estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] },
          metodo_pago: { notIn: ["Credito", "Crédito"] },
          fecha_venta: { gte: startOfPrevMonth, lte: endOfPrevMonth }
        },
        _sum: { total: true }
      }),
      prisma.abonos_Prestamo.aggregate({
        where: {
          Prestamo: { IdTienda: storeId },
          fecha: { gte: startOfPrevMonth, lte: endOfPrevMonth }
        },
        _sum: { monto: true }
      }),

      // 1.10 Empleado del Mes (Por mayor facturación total)
      prisma.ventas.groupBy({
        by: ['id_usuario'],
        where: {
          IdTienda: storeId,
          estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] },
          fecha_venta: { gte: startOfMonth }
        },
        _sum: { total: true },
        orderBy: { _sum: { total: 'desc' } },
        take: 1
      })
    ]);

    // Métricas de Ventas y Flujo de Caja
    const ventasTotalesHoy = Number(ventasTotalesResult._sum.total || 0);
    const ventasLiquidasHoy = Number(ventasLiquidasResult._sum.total || 0);
    const abonosHoy = Number(abonosHoyResult._sum.monto || 0);
    const ventasCreditoHoy = Math.max(0, ventasTotalesHoy - ventasLiquidasHoy);

    // Flujo de Caja Real = Dinero líquido entrado (Ventas Contado/Mixto + Cobro de Abonos)
    const flujoCajaHoy = ventasLiquidasHoy + abonosHoy;

    // Consolidar Ganancias Globales
    const gananciasHoy = Number(gananciaHoyResult[0]?.ganancia_total || 0);
    const gananciasMes = Number(gananciaMesResult[0]?.ganancia_total || 0);

    // Conteo de Stock Bajo
    const productosBajos = Number(stockBajoResult[0]?.total || 0);

    // Producto Top
    const topProductoName = topProductoQuery[0]?.nombre || "N/A";
    const topProductoCant = Number(topProductoQuery[0]?.cantidad || 0);

    // Comparativa Mensual
    const ventasEsteMes = Number(ventasEsteMesResult._sum.total || 0) + Number(abonosEsteMesResult._sum.monto || 0);
    const ventasMesAnterior = Number(ventasMesAnteriorResult._sum.total || 0) + Number(abonosMesAnteriorResult._sum.monto || 0);

    let porcentajeCrecimiento = 0;
    if (ventasMesAnterior > 0) {
      porcentajeCrecimiento = ((ventasEsteMes - ventasMesAnterior) / ventasMesAnterior) * 100;
    } else if (ventasEsteMes > 0) {
      porcentajeCrecimiento = 100;
    }

    // Datos del Empleado Estrella del Mes (con contingencia COALESCE)
    let topEmpleadoName = "N/A";
    let topEmpleadoVentas = 0;
    let topEmpleadoGanancia = 0;

    if (topEmpleadoQuery.length > 0) {
      const topUserId = topEmpleadoQuery[0].id_usuario;
      const [usr, empGananciaRes] = await Promise.all([
        prisma.usuarios.findUnique({ 
          where: { id_usuario: topUserId },
          select: { usuario: true }
        }),
        prisma.$queryRaw<{ ganancia: number }[]>`
          SELECT 
            ISNULL(SUM((
              CAST(dv.precio_unitario AS FLOAT) - 
              COALESCE(
                NULLIF(CAST(dv.costo_unitario AS FLOAT), 0),
                CAST(pv.precio_compra AS FLOAT),
                CAST(pk.precio_compra AS FLOAT),
                CAST(prod.precio_compra AS FLOAT),
                0
              )
            ) * dv.cantidad), 0) AS ganancia
          FROM Detalles_Venta dv
          INNER JOIN Ventas v ON dv.id_venta = v.id_venta
          LEFT JOIN Productos prod ON dv.id_producto = prod.id_producto
          LEFT JOIN ProductoVariantes pv ON dv.id_variante = pv.id_variante
          LEFT JOIN Pantallas_Knijico pk ON dv.id_pantalla_knijico = pk.id_pantalla
          WHERE v.IdTienda = ${storeId}
            AND v.id_usuario = ${topUserId}
            AND v.estado NOT IN ('Anulada', 'Anulado', 'ANULADA', 'Cancelada')
            AND v.fecha_venta >= ${startOfMonth}
        `
      ]);

      if (usr) {
        topEmpleadoName = usr.usuario;
        topEmpleadoVentas = Number(topEmpleadoQuery[0]._sum.total || 0);
        topEmpleadoGanancia = Number(empGananciaRes[0]?.ganancia || 0);
      }
    }

    return {
      success: true,
      data: {
        flujoCajaHoy,
        ventasTotalesHoy,
        ventasLiquidasHoy,
        ventasCreditoHoy,
        abonosHoy,
        ventasHoy: flujoCajaHoy, // Compatibilidad retroactiva
        gananciasHoy,
        gananciasMes,
        equiposTaller,
        productosBajos,
        topProducto: { nombre: topProductoName, cantidad: topProductoCant },
        ventasMensuales: { 
          esteMes: ventasEsteMes, 
          mesAnterior: ventasMesAnterior, 
          crecimiento: porcentajeCrecimiento 
        },
        topEmpleado: { nombre: topEmpleadoName, total: topEmpleadoVentas, ganancia: topEmpleadoGanancia }
      }
    };
  } catch (error) {
    console.error("Error getDashboardStats:", error);
    return { success: false, error: "Error al cargar estadísticas." };
  }
}

export async function getSalesChartData(storeId: number, startDateStr?: string, endDateStr?: string) {
  try {
    noStore();
    const { y, m, d } = getHondurasDateRanges();

    let start: Date;
    let end: Date;
    let startLocalYear: number;
    let startLocalMonth: number;
    let startLocalDay: number;
    let endLocalYear: number;
    let endLocalMonth: number;
    let endLocalDay: number;

    if (startDateStr && endDateStr) {
      const sParts = startDateStr.split('-').map(Number);
      const eParts = endDateStr.split('-').map(Number);
      startLocalYear = sParts[0];
      startLocalMonth = sParts[1] - 1;
      startLocalDay = sParts[2];
      endLocalYear = eParts[0];
      endLocalMonth = eParts[1] - 1;
      endLocalDay = eParts[2];

      start = new Date(Date.UTC(startLocalYear, startLocalMonth, startLocalDay, 6, 0, 0, 0));
      end = new Date(Date.UTC(endLocalYear, endLocalMonth, endLocalDay + 1, 5, 59, 59, 999));
    } else {
      // Por defecto: Últimos 7 días hasta hoy en hora de Honduras
      const pastDate = new Date(Date.UTC(y, m, d - 6));
      startLocalYear = pastDate.getUTCFullYear();
      startLocalMonth = pastDate.getUTCMonth();
      startLocalDay = pastDate.getUTCDate();
      endLocalYear = y;
      endLocalMonth = m;
      endLocalDay = d;

      start = new Date(Date.UTC(startLocalYear, startLocalMonth, startLocalDay, 6, 0, 0, 0));
      end = new Date(Date.UTC(endLocalYear, endLocalMonth, endLocalDay + 1, 5, 59, 59, 999));
    }

    // Agrupación y suma directamente en motor SQL Server aplicando DATEADD(hour, -6, ...) para Honduras
    const [salesRows, abonosRows] = await Promise.all([
      prisma.$queryRaw<{ dia: string; total: number }[]>`
        SELECT 
          CONVERT(VARCHAR(10), DATEADD(hour, -6, v.fecha_venta), 120) AS dia,
          ISNULL(SUM(CAST(v.total AS FLOAT)), 0) AS total
        FROM Ventas v
        WHERE v.IdTienda = ${storeId}
          AND v.estado NOT IN ('Anulada', 'Anulado', 'ANULADA', 'Cancelada')
          AND v.metodo_pago NOT IN ('Credito', 'Crédito')
          AND v.fecha_venta >= ${start} AND v.fecha_venta <= ${end}
        GROUP BY CONVERT(VARCHAR(10), DATEADD(hour, -6, v.fecha_venta), 120)
        ORDER BY dia ASC
      `,
      prisma.$queryRaw<{ dia: string; total: number }[]>`
        SELECT 
          CONVERT(VARCHAR(10), DATEADD(hour, -6, a.fecha), 120) AS dia,
          ISNULL(SUM(CAST(a.monto AS FLOAT)), 0) AS total
        FROM Abonos_Prestamo a
        INNER JOIN Prestamos p ON a.id_prestamo = p.id_prestamo
        WHERE p.IdTienda = ${storeId}
          AND a.fecha >= ${start} AND a.fecha <= ${end}
        GROUP BY CONVERT(VARCHAR(10), DATEADD(hour, -6, a.fecha), 120)
        ORDER BY dia ASC
      `
    ]);

    // Construcción del calendario de días en el rango garantizando ceros en días sin ventas
    const daysMap = new Map<string, number>();
    const curDate = new Date(Date.UTC(startLocalYear, startLocalMonth, startLocalDay));
    const targetEndDate = new Date(Date.UTC(endLocalYear, endLocalMonth, endLocalDay));

    while (curDate <= targetEndDate) {
      const cy = curDate.getUTCFullYear();
      const cm = String(curDate.getUTCMonth() + 1).padStart(2, '0');
      const cd = String(curDate.getUTCDate()).padStart(2, '0');
      daysMap.set(`${cy}-${cm}-${cd}`, 0);
      curDate.setUTCDate(curDate.getUTCDate() + 1);
    }

    // Incorporar totales acumulados desde SQL
    for (const row of salesRows) {
      if (row.dia && daysMap.has(row.dia)) {
        daysMap.set(row.dia, daysMap.get(row.dia)! + Number(row.total || 0));
      } else if (row.dia) {
        daysMap.set(row.dia, Number(row.total || 0));
      }
    }
    for (const row of abonosRows) {
      if (row.dia && daysMap.has(row.dia)) {
        daysMap.set(row.dia, daysMap.get(row.dia)! + Number(row.total || 0));
      } else if (row.dia) {
        daysMap.set(row.dia, Number(row.total || 0));
      }
    }

    // Formatear para Recharts (DD/MM)
    const chartData = Array.from(daysMap.entries()).map(([dateStr, total]) => {
      const [year, month, day] = dateStr.split('-');
      return {
        name: `${day}/${month}`,
        total: Math.round(total * 100) / 100
      };
    });

    return { success: true, data: chartData };
  } catch (error) {
    console.error("Error getSalesChartData:", error);
    return { success: false, data: [] };
  }
}

export async function getTallerUrgente(storeId: number) {
  try {
    const ordenes = await prisma.ordenes_Reparacion.findMany({
      where: {
        IdTienda: storeId,
        estado: { not: "Entregado" },
        eliminado: false
      },
      orderBy: {
        fecha_ingreso: 'asc'
      },
      take: 5,
      include: {
        Equipo: {
          include: {
            Cliente: true,
            Marca: true,
            Tipo: true
          }
        }
      }
    });
    return { success: true, data: ordenes };
  } catch (error) {
    console.error("Error getTallerUrgente:", error);
    return { success: false, data: [] };
  }
}

export async function getCajaStatus(storeId: number) {
  try {
    const cajaAbierta = await prisma.cajas.findFirst({
      where: {
        IdTienda: storeId,
        estado: "Abierta"
      },
      include: {
        UsuarioAbre: true
      },
      orderBy: {
        fecha_apertura: 'desc'
      }
    });

    if (cajaAbierta) {
      return { success: true, isOpen: true, caja: cajaAbierta };
    }
    return { success: true, isOpen: false, caja: null };
  } catch (error) {
    console.error("Error getCajaStatus:", error);
    return { success: false, isOpen: false, caja: null };
  }
}

export async function getLowStockProducts(storeId: number) {
  try {
    // Consulta SQL pura con TOP 10 indexado. Cero descargas masivas de inventario.
    const productos = await prisma.$queryRaw<{ id: number; nombre: string; stock: number; minimo: number }[]>`
      SELECT TOP 10 
        it.id_producto AS id, 
        p.nombre_producto AS nombre, 
        it.stock, 
        it.stock_minimo AS minimo
      FROM InventarioTiendas it
      INNER JOIN Productos p ON it.id_producto = p.id_producto
      WHERE it.IdTienda = ${storeId} 
        AND (it.eliminado = 0 OR it.eliminado IS NULL)
        AND (p.eliminado = 0 OR p.eliminado IS NULL)
        AND (p.es_servicio = 0 OR p.es_servicio IS NULL)
        AND it.stock <= it.stock_minimo
      ORDER BY it.stock ASC
    `;
    return { success: true, data: productos };
  } catch (error) {
    console.error("Error getLowStockProducts:", error);
    return { success: false, data: [] };
  }
}
