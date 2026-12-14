import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const caja = await prisma.cajas.findFirst({
      where: { estado: 'Abierta' },
      orderBy: { fecha_apertura: 'desc' }
    });

    if (!caja) return NextResponse.json({ error: 'No open caja' });

    const ventas = await prisma.ventas.findMany({
      where: { id_caja: caja.id_caja, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } }
    });

    const movimientos = await prisma.movimientos_Caja.findMany({
      where: { id_caja: caja.id_caja }
    });

    return NextResponse.json({
      caja,
      ventas: ventas.map(v => ({ id: v.id_venta, total: v.total, metodo: v.metodo_pago, estado: v.estado })),
      movimientos: movimientos.map(m => ({ id: m.id_movimiento, monto: m.monto, tipo: m.tipo, concepto: m.concepto }))
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message });
  }
}
