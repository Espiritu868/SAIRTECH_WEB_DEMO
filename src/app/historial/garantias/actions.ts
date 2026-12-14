"use server";

import { prisma } from "@/lib/prisma";
import { getCajaActiva } from "@/app/caja/actions";
import { getHNDayRange } from "@/lib/timezone";

export async function searchGarantias(storeId: number, searchTerm: string = "") {
  try {
    const searchFilter = searchTerm
      ? {
          OR: [
            { imei: { contains: searchTerm } },
            { descripcion: { contains: searchTerm } },
            { Venta: { Cliente: { nombre: { contains: searchTerm } } } },
            { Venta: { id_venta: isNaN(Number(searchTerm)) ? undefined : Number(searchTerm) } }
          ]
        }
      : {};

    const baseFilters: any[] = [
      { Venta: { IdTienda: storeId } },
      {
        OR: [
          { Venta: { estado: null } },
          { Venta: { estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } } }
        ]
      },
      { dias_garantia: { gt: 0 } },
      { imei: { not: "" } }
    ];

    if (searchTerm) {
      baseFilters.push(searchFilter);
    }

    const detalles = await prisma.detalles_Venta.findMany({
      where: {
        AND: baseFilters
      },
      include: {
        Venta: {
          include: { Cliente: true }
        },
        Reclamos: {
          include: { Usuario: { select: { usuario: true } } },
          orderBy: { fecha_reclamo: 'desc' }
        }
      },
      orderBy: {
        id_detalle: 'desc'
      },
      take: 200
    });

    const now = new Date();
    const hoyHN = getHNDayRange(now);
    
    return detalles.map(d => {
      const fechaCompra = d.Venta.fecha_venta || now;
      const compraHN = getHNDayRange(fechaCompra);
      const diasGarantia = d.dias_garantia || 0;

      // Vencimiento anclado al final del día local en Honduras (23:59:59.999 HN = 05:59:59.999 UTC del día siguiente)
      const fechaVencimiento = new Date(
        Date.UTC(compraHN.year, compraHN.month - 1, compraHN.day + diasGarantia + 1, 5, 59, 59, 999)
      );
      const inicioDiaVencimiento = new Date(
        Date.UTC(compraHN.year, compraHN.month - 1, compraHN.day + diasGarantia, 6, 0, 0, 0)
      );
      
      const isVencida = now > fechaVencimiento;
      const diasRestantes = Math.round((inicioDiaVencimiento.getTime() - hoyHN.start.getTime()) / (1000 * 3600 * 24));
      
      return {
        id_detalle: d.id_detalle,
        id_venta: d.id_venta,
        fecha_compra: fechaCompra,
        fecha_vencimiento: fechaVencimiento,
        dias_garantia: d.dias_garantia || 0,
        dias_restantes: diasRestantes,
        is_vencida: isVencida,
        cliente_nombre: d.Venta?.Cliente?.nombre || "Consumidor Final",
        cliente_telefono: d.Venta?.Cliente?.telefono || "",
        producto: d.descripcion,
        imei: d.imei || "",
        precio: Number(d.precio_unitario),
        reclamos: d.Reclamos
      };
    });
  } catch (err) {
    console.error("Error searchGarantias:", err);
    return [];
  }
}

export async function createReclamo(id_detalle_venta: number, userId: number, notas: string) {
  try {
    const reclamo = await prisma.reclamos_Garantia.create({
      data: {
        id_detalle_venta,
        id_usuario: userId,
        notas_tecnico: notas,
        estado: 'En Revisión'
      }
    });
    return { success: true, reclamo };
  } catch (err: any) {
    console.error("Error createReclamo:", err);
    return { success: false, error: err.message };
  }
}

export async function updateReclamoEstado(id_reclamo: number, estado: string, resolucion: string) {
  try {
    const reclamo = await prisma.reclamos_Garantia.update({
      where: { id_reclamo },
      data: { estado, resolucion }
    });
    return { success: true, reclamo };
  } catch (err: any) {
    console.error("Error updateReclamoEstado:", err);
    return { success: false, error: err.message };
  }
}
