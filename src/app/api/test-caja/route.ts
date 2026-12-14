import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { startOfDay, endOfDay, parseISO } from 'date-fns';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const targetDateStr = '2026-09-26';
    const startDate = startOfDay(parseISO(targetDateStr));
    const endDate = endOfDay(parseISO(targetDateStr));

    const cajas = await prisma.cajas.findMany({
      where: {
        OR: [
          { fecha_apertura: { gte: startDate, lte: endDate } },
          { fecha_cierre: { gte: startDate, lte: endDate } }
        ]
      },
      include: { Tienda: true }
    });

    if (cajas.length === 0) {
      return NextResponse.json({ error: 'No cajas found for today' });
    }

    let report = '';
    let granTotalFondo = 0;
    let granTotalVentasEfectivo = 0;
    let granTotalIngresosManuales = 0;
    let granTotalEgresosManuales = 0;
    let granTotalEsperado = 0;

    for (const caja of cajas) {
      report += `--- CAJA ID: ${caja.id_caja} | SUCURSAL: ${caja.Tienda?.Nombre || 'N/A'} | ESTADO: ${caja.estado} ---\n`;
      const fondoInicial = Number(caja.monto_inicial || 0);
      
      const ventas = await prisma.ventas.findMany({
        where: { id_caja: caja.id_caja, metodo_pago: 'Efectivo', estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } }
      });
      const ventasEfectivo = ventas.reduce((sum, v) => sum + Number(v.total || 0), 0);

      const movimientos = await prisma.movimientos_Caja.findMany({ where: { id_caja: caja.id_caja } });
      const ingresosManuales = movimientos
        .filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS"))
        .reduce((sum, m) => sum + Number(m.monto || 0), 0);
      const egresosManuales = movimientos
        .filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci"))
        .reduce((sum, m) => sum + Number(m.monto || 0), 0);

      const totalEsperado = fondoInicial + ventasEfectivo + ingresosManuales - egresosManuales;

      granTotalFondo += fondoInicial;
      granTotalVentasEfectivo += ventasEfectivo;
      granTotalIngresosManuales += ingresosManuales;
      granTotalEgresosManuales += egresosManuales;
      granTotalEsperado += totalEsperado;

      report += `  + Fondo Inicial:        L. ${fondoInicial.toFixed(2)}\n`;
      report += `  + Ventas en Efectivo:   L. ${ventasEfectivo.toFixed(2)}\n`;
      report += `  + Ingresos Manuales:    L. ${ingresosManuales.toFixed(2)}\n`;
      report += `  - Egresos Manuales:     L. ${egresosManuales.toFixed(2)}\n`;
      report += `  = EFECTIVO ESPERADO:    L. ${totalEsperado.toFixed(2)}\n\n`;
    }

    report += `======================================================\n`;
    report += ` RESUMEN GLOBAL DEL DÍA (${cajas.length} Cajas)\n`;
    report += `======================================================\n`;
    report += `Total Fondos Iniciales:   L. ${granTotalFondo.toFixed(2)}\n`;
    report += `Total Ventas Efectivo:    L. ${granTotalVentasEfectivo.toFixed(2)}\n`;
    report += `Total Ingresos Manuales:  L. ${granTotalIngresosManuales.toFixed(2)}\n`;
    report += `Total Egresos Manuales:   L. ${granTotalEgresosManuales.toFixed(2)}\n`;
    report += `GRAN TOTAL ESPERADO EN CAJA HOY: L. ${granTotalEsperado.toFixed(2)}\n`;

    return NextResponse.json({ report });
  } catch (error: any) {
    return NextResponse.json({ error: error.message });
  }
}
