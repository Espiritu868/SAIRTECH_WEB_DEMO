"use server";

import { prisma } from "@/lib/prisma";

export async function getProveedores(searchTerm: string = "") {
  try {
    const term = searchTerm.trim().toUpperCase();
    const whereClause: any = {
      estado: { not: "Eliminado" }
    };

    const searchWords = term.split(' ').filter(w => w.length > 0);
    if (searchWords.length > 0) {
      whereClause.AND = searchWords.map(word => ({
        OR: [
          { empresa: { contains: word } },
          { nombre_contacto: { contains: word } },
          { telefono: { contains: word } }
        ]
      }));
    }

    const proveedores = await prisma.proveedores.findMany({
      where: whereClause,
      orderBy: { empresa: 'asc' }
    });

    return { success: true, data: proveedores };
  } catch (error: any) {
    console.error("Error obteniendo proveedores:", error);
    return { success: false, error: error.message };
  }
}

export async function saveProveedor(data: {
  id_proveedor?: number;
  empresa: string;
  nombre_contacto?: string;
  telefono?: string;
  direccion?: string;
  tipo_repuestos?: string;
}) {
  try {
    const { id_proveedor, ...rest } = data;
    
    // Convert to uppercase
    const toSave = {
      empresa: rest.empresa.trim().toUpperCase(),
      nombre_contacto: rest.nombre_contacto?.trim().toUpperCase() || null,
      telefono: rest.telefono?.trim().replace(/[^0-9]/g, '') || null, // solo numeros
      direccion: rest.direccion?.trim().toUpperCase() || null,
      tipo_repuestos: rest.tipo_repuestos?.trim().toUpperCase() || null,
    };

    if (!toSave.empresa) {
      return { success: false, error: "El nombre de la empresa es obligatorio" };
    }

    if (id_proveedor) {
      // Update
      const updated = await prisma.proveedores.update({
        where: { id_proveedor: Number(id_proveedor) },
        data: toSave
      });
      return { success: true, data: updated };
    } else {
      // Create
      const created = await prisma.proveedores.create({
        data: toSave
      });
      return { success: true, data: created };
    }
  } catch (error: any) {
    console.error("Error guardando proveedor:", error);
    return { success: false, error: error.message };
  }
}

export async function deleteProveedor(id_proveedor: number) {
  try {
    await prisma.proveedores.update({
      where: { id_proveedor },
      data: { estado: "Eliminado" }
    });
    return { success: true };
  } catch (error: any) {
    console.error("Error eliminando proveedor:", error);
    return { success: false, error: error.message };
  }
}
