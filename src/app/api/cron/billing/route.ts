import { NextResponse } from 'next/server';
import { enviarRecordatorioPagos } from '@/lib/mailer';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const isManualTrigger = searchParams.get('trigger') === 'today';

  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth() + 1;

  const itemsAFacturar = [];

  if (currentDay === 6 || isManualTrigger) {
    itemsAFacturar.push({
      nombre: 'Servidor Nube (Contabo Cloud VPS 4)',
      costoUSD: 5.50,
      ciclo: 'Mensual'
    });
  }

  if ((currentDay === 6 && currentMonth === 9) || isManualTrigger) {
    itemsAFacturar.push({
      nombre: 'Dominio Web (Cloudflare caesolutions.tech)',
      costoUSD: 9.99,
      ciclo: 'Anual'
    });
  }

  if (itemsAFacturar.length === 0) {
    return NextResponse.json({ message: 'Hoy no hay cobros pendientes.' }, { status: 200 });
  }

  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD');
    const data = await response.json();
    const tasaCambio = data?.rates?.HNL || 24.80;

    const totalUSD = itemsAFacturar.reduce((acc, item) => acc + item.costoUSD, 0);
    const totalHNL = totalUSD * tasaCambio;

    const exito = await enviarRecordatorioPagos(itemsAFacturar, totalUSD, totalHNL, tasaCambio);

    if (exito) {
      return NextResponse.json({
        message: 'Recordatorio enviado exitosamente.',
        items: itemsAFacturar,
        totalUSD,
        totalHNL,
        tasaCambio
      }, { status: 200 });
    } else {
      throw new Error('Fallo al enviar correo');
    }
  } catch (error) {
    console.error('Error en el cron de pagos:', error);
    return NextResponse.json({ error: 'Hubo un error al procesar los cobros.' }, { status: 500 });
  }
}
