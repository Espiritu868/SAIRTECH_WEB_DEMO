"use server";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function savePrintTemplates(storeId: number, data: {
  mensaje_ticket_pos: string;
  mensaje_ticket_taller: string;
  mensaje_ticket_abono: string;
}) {
  try {
    await prisma.tiendas.update({
      where: { IdTienda: storeId },
      data: {
        mensaje_ticket_pos: data.mensaje_ticket_pos,
        mensaje_ticket_taller: data.mensaje_ticket_taller,
        mensaje_ticket_abono: data.mensaje_ticket_abono
      }
    });

    revalidatePath("/admin/impresiones");
    revalidatePath("/pos");
    revalidatePath("/taller");
    
    return { success: true };
  } catch (error) {
    console.error("Error saving templates:", error);
    return { success: false, error: "No se pudieron guardar las plantillas." };
  }
}

export async function getCategoriasPoliticas() {
  try {
    const categorias = await prisma.categorias_Productos.findMany({
      select: {
        id_categoria: true,
        nombre_categoria: true,
        politicas_garantia: true,
        solicitar_identificador: true
      },
      orderBy: { nombre_categoria: 'asc' }
    });
    return categorias;
  } catch (error) {
    console.error("Error fetching categorias:", error);
    return [];
  }
}

export async function saveCategoriaPolitica(id_categoria: number, politicas_garantia: string) {
  try {
    await prisma.categorias_Productos.update({
      where: { id_categoria },
      data: { politicas_garantia }
    });
    return { success: true };
  } catch (error) {
    console.error("Error saving category policy:", error);
    return { success: false, error: "No se pudo guardar la política de la categoría." };
  }
}

export async function saveNombreEtiqueta(storeId: number, nombre_etiqueta: string) {
  try {
    if (storeId) {
      await prisma.tiendas.update({
        where: { IdTienda: storeId },
        data: { nombre_etiqueta: nombre_etiqueta || null }
      });
    }

    const config = await prisma.configuracion_Empresa.findFirst();
    if (config) {
      await prisma.configuracion_Empresa.update({
        where: { id_configuracion: config.id_configuracion },
        data: { nombre_etiqueta: nombre_etiqueta || null }
      });
    } else {
      await prisma.configuracion_Empresa.create({
        data: {
          nombre_empresa: "SAIRTECH",
          nombre_etiqueta: nombre_etiqueta || null
        }
      });
    }

    revalidatePath("/admin/impresiones");
    revalidatePath("/admin/empresa");
    revalidatePath("/inventario");
    return { success: true };
  } catch (error) {
    console.error("Error saving nombre etiqueta:", error);
    return { success: false, error: "No se pudo guardar el nombre para etiquetas." };
  }
}

