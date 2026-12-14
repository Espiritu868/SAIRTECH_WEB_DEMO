"use server";

import { prisma } from "@/lib/prisma";
import { logError } from "@/lib/logger";
import { startOfMonth, endOfMonth, startOfDay, endOfDay, parseISO, subMonths, format } from "date-fns";
import { unstable_noStore as noStore } from "next/cache";

export async function getReportesStats(startDateIso: string, endDateIso: string, idTienda: number) {
  try {
    noStore();
    const startDate = startOfDay(parseISO(startDateIso));
    const endDate = endOfDay(parseISO(endDateIso));

    // 1. Obtener todas las ventas completadas en este rango
    const ventas = await prisma.ventas.findMany({
      where: {
        IdTienda: idTienda,
        metodo_pago: { notIn: ["Credito", "Crédito"] },
        fecha_venta: {
          gte: startDate,
          lte: endDate
        }
      },
      include: {
        Detalles_Venta: true
      }
    });
    console.log(`[DEBUG REPORTES] Total devueltos (incluye anuladas): ${ventas.length}. IDs: ${ventas.map(v => `${v.id_venta}(${v.estado})`).join(', ')}`);

    // 2. Calcular métricas generales
    let ingresosBrutos = 0;
    let costoTotal = 0;
    let pagosEfectivo = 0;
    let pagosTarjeta = 0;
    let pagosTransf = 0;
    
    // Para grÃ¡fica de dÃ­as
    const ventasPorDia: Record<string, { ingresos: number; costos: number }> = {};
    
    // Para top productos
    const productosVendidos: Record<string, { cantidad: number; ingresos: number; ganancia: number }> = {};

    // Para la vista de cuaderno
    const libroDiario: Array<{ id: string; id_venta: number; hora: string; cantidad: number; producto: string; ingreso: number; ganancia: number }> = [];

    // 2.5. Obtener Abonos de Préstamos en el rango
    const abonos = await prisma.abonos_Prestamo.findMany({
      where: {
        fecha: {
          gte: startDate,
          lte: endDate
        },
        Prestamo: {
          IdTienda: idTienda
        }
      },
      include: {
        Prestamo: {
          include: {
            Venta: {
              include: { Detalles_Venta: true }
            }
          }
        }
      }
    });

    ventas.forEach(v => {
      const fecha = v.fecha_venta ? format(new Date(v.fecha_venta), 'yyyy-MM-dd') : 'N/A';
      
      const isAnulada = v.estado?.toUpperCase() === 'ANULADA' || v.estado?.toUpperCase() === 'CANCELADA';
      const totalVenta = isAnulada ? 0 : Number(v.total);
      
      ingresosBrutos += totalVenta;

      if (!isAnulada) {
        if (v.metodo_pago === 'Efectivo') pagosEfectivo += totalVenta;
        else if (v.metodo_pago === 'Tarjeta') pagosTarjeta += totalVenta;
        else pagosTransf += totalVenta;
      }

      if (!ventasPorDia[fecha]) {
        ventasPorDia[fecha] = { ingresos: 0, costos: 0 };
      }
      ventasPorDia[fecha].ingresos += totalVenta;

      // Procesar detalles
      let costoVenta = 0;
      v.Detalles_Venta.forEach(d => {
        const qty = d.cantidad;
        const costoUni = Number(d.costo_unitario || 0);
        const ingresoDetalle = isAnulada ? 0 : Number(d.subtotal || 0);
        const costoDetalle = isAnulada ? 0 : costoUni * qty;
        
        costoVenta += costoDetalle;
        costoTotal += costoDetalle;

        // Rastrear top productos
        const prodName = d.descripcion || 'Desconocido';
        if (!isAnulada) {
          if (!productosVendidos[prodName]) {
            productosVendidos[prodName] = { cantidad: 0, ingresos: 0, ganancia: 0 };
          }
          productosVendidos[prodName].cantidad += qty;
          productosVendidos[prodName].ingresos += ingresoDetalle;
          const gananciaDetalle = ingresoDetalle - costoDetalle;
          productosVendidos[prodName].ganancia += gananciaDetalle;
        }

        const gananciaParaDiario = ingresoDetalle - costoDetalle;

        // Formatear hora de la venta (ej. 05:26 p. m.) en zona horaria de Honduras
        let horaVenta = 'N/A';
        if (v.fecha_venta) {
          const dateObj = new Date(v.fecha_venta);
          horaVenta = dateObj.toLocaleTimeString('es-HN', { timeZone: 'America/Tegucigalpa', hour: '2-digit', minute: '2-digit', hour12: true });
        }

        // Agregar al libro diario
        libroDiario.push({
          id: d.id_detalle + '-' + Math.random().toString(36).substr(2, 5),
          id_venta: v.id_venta,
          hora: horaVenta,
          cantidad: qty,
          producto: isAnulada ? `[ANULADA] ${prodName}` : prodName,
          ingreso: ingresoDetalle,
          ganancia: gananciaParaDiario,
          _timestamp: v.fecha_venta ? new Date(v.fecha_venta).getTime() : 0,
          isAnulada: isAnulada
        } as any);
      });

      ventasPorDia[fecha].costos += costoVenta;
    });

    // Procesar Abonos (Ingresos y Costos Diferidos)
    abonos.forEach(abono => {
      const fechaAbono = abono.fecha ? format(new Date(abono.fecha), 'yyyy-MM-dd') : 'N/A';
      const montoAbono = Number(abono.monto);

      ingresosBrutos += montoAbono;
      pagosEfectivo += montoAbono; // Asumimos efectivo para abonos

      if (!ventasPorDia[fechaAbono]) {
        ventasPorDia[fechaAbono] = { ingresos: 0, costos: 0 };
      }
      ventasPorDia[fechaAbono].ingresos += montoAbono;

      // Calcular costo proporcional y formatear descripción
      let descripcion = `[ABONO A PRÉSTAMO] ${abono.Prestamo?.concepto || ''}`;
      let costoAbono = 0;

      if (abono.Prestamo?.Venta?.Detalles_Venta) {
        const nombres = abono.Prestamo.Venta.Detalles_Venta.map(d => `${d.cantidad}x ${d.descripcion}`).join(', ');
        if (nombres) {
          descripcion = `[ABONO] ${nombres}`;
        }

        let costoTotalVenta = 0;
        let totalVenta = Number(abono.Prestamo.Venta.total) || Number(abono.Prestamo.total);
        
        abono.Prestamo.Venta.Detalles_Venta.forEach(d => {
          costoTotalVenta += Number(d.costo_unitario || 0) * d.cantidad;
        });

        if (totalVenta > 0) {
          costoAbono = (montoAbono / totalVenta) * costoTotalVenta;
        }

        // Sumar a costos globales proporcionalmente
        costoTotal += costoAbono;
        ventasPorDia[fechaAbono].costos += costoAbono;

        // Agregar proporcional a top productos
        abono.Prestamo.Venta.Detalles_Venta.forEach(d => {
          const qty = d.cantidad;
          const costoUni = Number(d.costo_unitario || 0);
          const ingresoDetalle = Number(d.subtotal || 0);
          const prop = montoAbono / totalVenta;

          const prodName = d.descripcion || 'Desconocido';
          if (!productosVendidos[prodName]) {
            productosVendidos[prodName] = { cantidad: 0, ingresos: 0, ganancia: 0 };
          }
          
          // Nota: Si queremos registrar la cantidad vendida solo 1 vez, podríamos omitirlo aquí, 
          // pero como es cash basis, podemos adjudicar fracción o simplemente no sumar cantidad, solo ingresos y ganancias.
          // Para no ensuciar las cantidades, sumamos ingresos y ganancias proporcionales.
          productosVendidos[prodName].ingresos += ingresoDetalle * prop;
          productosVendidos[prodName].ganancia += (ingresoDetalle * prop) - (costoUni * qty * prop);
        });
      }

      // Add to libro diario
      let horaAbono = 'N/A';
      if (abono.fecha) {
        const dateObj = new Date(abono.fecha);
        horaAbono = dateObj.toLocaleTimeString('es-HN', { timeZone: 'America/Tegucigalpa', hour: '2-digit', minute: '2-digit', hour12: true });
      }

      libroDiario.push({
        id: 'abono-' + abono.id_abono,
        id_venta: abono.Prestamo?.id_venta || 0,
        hora: horaAbono,
        cantidad: 1,
        producto: descripcion,
        ingreso: montoAbono,
        ganancia: montoAbono - costoAbono,
        _timestamp: abono.fecha ? new Date(abono.fecha).getTime() : 0
      } as any);
    });

    // Sort libroDiario by timestamp
    libroDiario.sort((a: any, b: any) => a._timestamp - b._timestamp);

    const gananciaNeta = ingresosBrutos - costoTotal;
    const margenNeta = ingresosBrutos > 0 ? (gananciaNeta / ingresosBrutos) * 100 : 0;

    // Convertir a arreglos para grÃ¡ficos
    const chartDataDias = Object.keys(ventasPorDia).sort().map(fecha => ({
      fecha,
      ingresos: ventasPorDia[fecha].ingresos,
      costos: ventasPorDia[fecha].costos,
      ganancia: ventasPorDia[fecha].ingresos - ventasPorDia[fecha].costos
    }));

    const topProductos = Object.keys(productosVendidos)
      .map(nombre => ({
        nombre,
        ...productosVendidos[nombre]
      }))
      .sort((a, b) => b.ganancia - a.ganancia) // Ordenar por el que deja mÃ¡s ganancia
      .slice(0, 10); // Top 10

    // TambiÃ©n traemos los totales del mes anterior para comparativa
    const prevStart = subMonths(startDate, 1);
    const prevEnd = subMonths(endDate, 1);
    
    const prevVentas = await prisma.ventas.findMany({
      where: {
        IdTienda: idTienda,
        estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] },
        metodo_pago: { notIn: ["Credito", "Crédito"] },
        fecha_venta: {
          gte: prevStart,
          lte: prevEnd
        }
      },
      select: { total: true }
    });
    
    const prevVentasIngresos = prevVentas.reduce((sum, v) => sum + Number(v.total), 0);
    
    // Obtener abonos del mes anterior
    const prevAbonos = await prisma.abonos_Prestamo.findMany({
      where: {
        fecha: { gte: prevStart, lte: prevEnd },
        Prestamo: { IdTienda: idTienda }
      }
    });
    const prevAbonosIngresos = prevAbonos.reduce((sum, a) => sum + Number(a.monto), 0);
    
    const prevIngresosBrutos = prevVentasIngresos + prevAbonosIngresos;
    const crecimiento = prevIngresosBrutos > 0 
      ? ((ingresosBrutos - prevIngresosBrutos) / prevIngresosBrutos) * 100 
      : (ingresosBrutos > 0 ? 100 : 0);

    return {
      success: true,
      data: {
        ingresosBrutos,
        costoTotal,
        gananciaNeta,
        margenNeta,
        pagosEfectivo,
        pagosTarjeta,
        pagosTransf,
        chartDataDias,
        topProductos,
        libroDiario,
        crecimiento,
        prevIngresosBrutos
      }
    };

  } catch (error: any) {
    await logError("Reportes", "Error al generar estadisticas", error);
    return { success: false, error: "No se pudieron cargar las estadísticas." };
  }
}

export async function getDiasActivos(idTienda: number) {
  try {
    noStore();
    const ventas = await prisma.ventas.findMany({
      where: { IdTienda: idTienda, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } },
      select: { fecha_venta: true },
      orderBy: { fecha_venta: 'desc' }
    });
    
    const diasSet = new Set<string>();
    ventas.forEach(v => {
      if (v.fecha_venta) {
        // Formato YYYY-MM-DD local
        diasSet.add(format(new Date(v.fecha_venta), 'yyyy-MM-dd'));
      }
    });

    const dias = Array.from(diasSet);
    
    // Si no hay ventas, al menos devolvemos el día de hoy para que no explote la UI
    if (dias.length === 0) {
      dias.push(new Date().toISOString().split('T')[0]);
    }

    return { success: true, data: dias };
  } catch (error: any) {
    console.error("Error getDiasActivos", error);
    return { success: false, error: "Error al cargar días." };
  }
}
