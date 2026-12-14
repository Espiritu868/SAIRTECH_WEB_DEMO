"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function getTiendas() {
  try {
    const tiendas = await prisma.tiendas.findMany({
      orderBy: { IdTienda: 'asc' }
    });
    return { success: true, data: tiendas };
  } catch (error) {
    console.error("Error al obtener sucursales:", error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function createTienda(data: {
  Nombre: string;
  nombre_etiqueta?: string;
  Direccion: string;
  Telefono: string;
  propietario: string;
  rtn: string;
  telefono_secundario: string;
  correo_electronico: string;
  facebook: string;
  instagram: string;
  tiktok?: string;
  politicas_garantia?: string;
}) {
  try {
    const nuevaTienda = await prisma.tiendas.create({
      data: {
        Nombre: data.Nombre,
        nombre_etiqueta: data.nombre_etiqueta || null,
        Direccion: data.Direccion || null,
        Telefono: data.Telefono || null,
        Estado: "Activo",
        propietario: data.propietario || null,
        rtn: data.rtn || null,
        telefono_secundario: data.telefono_secundario || null,
        correo_electronico: data.correo_electronico || null,
        facebook: data.facebook || null,
        instagram: data.instagram || null,
        tiktok: data.tiktok || null,
        politicas_garantia: data.politicas_garantia || null
      }
    });

    // Asignación automática: Vincular todos los productos existentes a la nueva tienda con stock 0
    const todosLosProductos = await prisma.productos.findMany({
      select: { id_producto: true, precio_compra: true, precio_venta: true }
    });

    if (todosLosProductos.length > 0) {
      const inventariosData = todosLosProductos.map(p => ({
        IdTienda: nuevaTienda.IdTienda,
        id_producto: p.id_producto,
        stock: 0,
        stock_minimo: 5,
        id_ubicacion: null, // Sin ubicación por defecto
        precio_compra: Number(p.precio_compra || 0),
        precio_venta: Number(p.precio_venta || 0),
        eliminado: false
      }));

      await prisma.inventarioTiendas.createMany({
        data: inventariosData
      });
    }

    revalidatePath("/admin/empresa");
    return { success: true, data: nuevaTienda };
  } catch (error) {
    console.error("Error al crear sucursal:", error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function updateTienda(id: number, data: {
  Nombre: string;
  nombre_etiqueta?: string;
  Direccion: string;
  Telefono: string;
  propietario: string;
  rtn: string;
  telefono_secundario: string;
  correo_electronico: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  politicas_garantia?: string;
}) {
  try {
    const updated = await prisma.tiendas.update({
      where: { IdTienda: id },
      data: {
        Nombre: data.Nombre,
        nombre_etiqueta: data.nombre_etiqueta || null,
        Direccion: data.Direccion || null,
        Telefono: data.Telefono || null,
        propietario: data.propietario || null,
        rtn: data.rtn || null,
        telefono_secundario: data.telefono_secundario || null,
        correo_electronico: data.correo_electronico || null,
        facebook: data.facebook || null,
        instagram: data.instagram || null,
        tiktok: data.tiktok || null,
        politicas_garantia: data.politicas_garantia || null
      }
    });
    revalidatePath("/admin/empresa");
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error al actualizar sucursal:", error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function toggleEstadoTienda(id: number, currentEstado: string) {
  try {
    const nuevoEstado = currentEstado === "Activo" ? "Archivado" : "Activo";
    const updated = await prisma.tiendas.update({
      where: { IdTienda: id },
      data: { Estado: nuevoEstado }
    });
    revalidatePath("/admin/empresa");
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error al cambiar estado:", error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function getConfiguracionEmpresa() {
  try {
    const config = await prisma.configuracion_Empresa.findFirst();
    return { success: true, data: config };
  } catch (error) {
    console.error("Error al obtener configuracion empresa:", error);
    return { success: false, error: String(error) };
  }
}

export async function saveConfiguracionEmpresa(data: {
  nombre_empresa?: string;
  nombre_etiqueta?: string;
  logo_base64?: string;
}) {
  try {
    let config = await prisma.configuracion_Empresa.findFirst();
    if (config) {
      config = await prisma.configuracion_Empresa.update({
        where: { id_configuracion: config.id_configuracion },
        data: {
          ...(data.nombre_empresa !== undefined ? { nombre_empresa: data.nombre_empresa } : {}),
          ...(data.nombre_etiqueta !== undefined ? { nombre_etiqueta: data.nombre_etiqueta } : {}),
          ...(data.logo_base64 !== undefined ? { logo_base64: data.logo_base64 } : {})
        }
      });
    } else {
      config = await prisma.configuracion_Empresa.create({
        data: {
          nombre_empresa: data.nombre_empresa || "SAIRTECH",
          nombre_etiqueta: data.nombre_etiqueta || "SAIRTECH",
          logo_base64: data.logo_base64 || null
        }
      });
    }
    revalidatePath("/admin/empresa");
    revalidatePath("/admin/impresiones");
    revalidatePath("/inventario");
    return { success: true, data: config };
  } catch (error) {
    console.error("Error al guardar configuracion empresa:", error);
    return { success: false, error: String(error) };
  }
}
