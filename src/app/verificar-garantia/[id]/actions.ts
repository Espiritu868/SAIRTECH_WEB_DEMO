"use server";
import { prisma } from "@/lib/prisma";

export async function getPublicGarantiaData(id_detalle: number) {
  try {
    const detalle = await prisma.detalles_Venta.findUnique({
      where: { id_detalle },
      include: {
        Venta: {
          include: { 
            Cliente: true,
            Tienda: { select: { Nombre: true, Telefono: true, politicas_garantia: true } }
          }
        }
      }
    });

    if (!detalle || !detalle.Venta || !detalle.dias_garantia) return null;

    const fechaCompra = detalle.Venta.fecha_venta || new Date();
    const fechaVencimiento = new Date(fechaCompra);
    fechaVencimiento.setDate(fechaVencimiento.getDate() + detalle.dias_garantia);
    
    const now = new Date();
    const isVencida = now > fechaVencimiento;
    const diasRestantes = Math.ceil((fechaVencimiento.getTime() - now.getTime()) / (1000 * 3600 * 24));

    // Ocultar parcialmente el IMEI por seguridad (ej: ***-***-1234)
    const safeImei = detalle.imei ? `***-***-${detalle.imei.slice(-4)}` : '';
    const safeCliente = detalle.Venta.Cliente?.nombre 
      ? `${detalle.Venta.Cliente.nombre.charAt(0)}*** ${detalle.Venta.Cliente.nombre.split(' ').pop()}`
      : 'Cliente';

    return {
      tienda: detalle.Venta.Tienda.Nombre,
      telefono_tienda: detalle.Venta.Tienda.Telefono,
      producto: detalle.descripcion,
      imei: safeImei,
      cliente: safeCliente,
      fecha_compra: fechaCompra,
      fecha_vencimiento: fechaVencimiento,
      dias_restantes: diasRestantes,
      is_vencida: isVencida,
      ticket: detalle.id_venta,
      politicas_garantia: detalle.Venta.Tienda.politicas_garantia || "Términos y condiciones estándar aplican. Si el equipo presenta daños físicos, humedad, o sellos rotos, la garantía queda automáticamente anulada."
    };
  } catch (err) {
    return null;
  }
}
