import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { modulo, mensaje_corto, detalle_tecnico } = body;

    // Guardar el error en la base de datos
    const newLog = await prisma.log_Errores.create({
      data: {
        modulo: modulo || 'Sistema Global',
        mensaje_corto: mensaje_corto || 'Error Desconocido',
        detalle_tecnico: detalle_tecnico || 'Sin detalles adicionales',
      },
    });

    return NextResponse.json({ success: true, logId: newLog.id_error }, { status: 201 });
  } catch (error) {
    console.error('Error al guardar log de sistema:', error);
    return NextResponse.json({ success: false, error: 'Fallo al escribir el log' }, { status: 500 });
  }
}
