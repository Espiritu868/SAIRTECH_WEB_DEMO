"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function checkDeviceBinding(uuid: string) {
  try {
    const dispositivo = await prisma.dispositivos_POS.findUnique({
      where: { uuid: uuid },
      include: { Tienda: true }
    });
    
    if (dispositivo && dispositivo.estado === 'Activo') {
      if (dispositivo.Tienda && dispositivo.Tienda.Estado === 'Activo') {
        return { success: true, isBound: true, tienda: dispositivo.Tienda };
      }
    }
    return { success: true, isBound: false };
  } catch (error) {
    console.error("Error al verificar dispositivo:", error);
    return { success: false, error: "Error al verificar huella digital del dispositivo" };
  }
}

export async function getDevicesByStore(idTienda: number) {
  try {
    const dispositivos = await prisma.dispositivos_POS.findMany({
      where: { IdTienda: idTienda },
      orderBy: { fecha_registro: 'desc' }
    });
    return { success: true, data: dispositivos };
  } catch (error) {
    console.error("Error al obtener dispositivos:", error);
    return { success: false, error: "Error al obtener dispositivos" };
  }
}

export async function registerDevice(uuid: string, nombre: string, idTienda: number) {
  try {
    // Si ya existe, actualizamos su tienda
    const upserted = await prisma.dispositivos_POS.upsert({
      where: { uuid: uuid },
      update: {
        nombre: nombre,
        IdTienda: idTienda,
        estado: 'Activo'
      },
      create: {
        uuid: uuid,
        nombre: nombre,
        IdTienda: idTienda,
        estado: 'Activo'
      }
    });
    revalidatePath("/admin/empresa");
    return { success: true, data: upserted };
  } catch (error) {
    console.error("Error al registrar dispositivo:", error);
    return { success: false, error: "Error al registrar dispositivo" };
  }
}

export async function deactivateDevice(id_dispositivo: number) {
  try {
    const deleted = await prisma.dispositivos_POS.delete({
      where: { id_dispositivo: id_dispositivo }
    });
    revalidatePath("/admin/empresa");
    return { success: true, data: deleted };
  } catch (error) {
    console.error("Error al eliminar dispositivo:", error);
    return { success: false, error: "Error al eliminar dispositivo" };
  }
}
