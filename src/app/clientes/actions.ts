"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function getClientes() {
  try {
    const clientes = await prisma.clientes.findMany({
      where: {
        OR: [
          { estado: "Activo" },
          { estado: null } // Para registros antiguos que no tienen estado
        ]
      },
      orderBy: { id_cliente: "desc" }
    });
    return clientes;
  } catch (error) {
    console.error("Error fetching clientes:", error);
    return [];
  }
}

export async function createCliente(data: {
  numero_identidad?: string;
  nombre: string;
  apellido: string;
  telefono?: string;
  correo?: string;
}) {
  try {
    const newCliente = await prisma.clientes.create({
      data: {
        numero_identidad: data.numero_identidad || null,
        nombre: data.nombre.toUpperCase(),
        apellido: data.apellido.toUpperCase(),
        telefono: data.telefono || null,
        correo: data.correo || null,
        estado: "Activo"
      }
    });
    revalidatePath("/clientes");
    return { success: true, cliente: newCliente };
  } catch (error: any) {
    console.error("Error creating cliente:", error);
    if (error.code === 'P2002') {
      return { success: false, error: "El número de identidad ya existe" };
    }
    return { success: false, error: "Error interno del servidor" };
  }
}

export async function updateCliente(id: number, data: {
  numero_identidad?: string;
  nombre: string;
  apellido: string;
  telefono?: string;
  correo?: string;
}) {
  try {
    const updated = await prisma.clientes.update({
      where: { id_cliente: id },
      data: {
        numero_identidad: data.numero_identidad || null,
        nombre: data.nombre.toUpperCase(),
        apellido: data.apellido.toUpperCase(),
        telefono: data.telefono || null,
        correo: data.correo || null,
      }
    });
    revalidatePath("/clientes");
    return { success: true, cliente: updated };
  } catch (error: any) {
    console.error("Error updating cliente:", error);
    if (error.code === 'P2002') {
      return { success: false, error: "El número de identidad ya existe en otro cliente" };
    }
    return { success: false, error: "Error interno del servidor" };
  }
}

export async function deleteClienteLogico(id: number) {
  try {
    await prisma.clientes.update({
      where: { id_cliente: id },
      data: { estado: "Eliminado" }
    });
    revalidatePath("/clientes");
    return { success: true };
  } catch (error) {
    console.error("Error deleting cliente:", error);
    return { success: false, error: "No se pudo eliminar el cliente" };
  }
}

export async function checkClienteExists(
  campo: "numero_identidad" | "telefono" | "correo",
  valor: string,
  excludeId?: number
) {
  if (!valor || valor.trim() === "") return false;
  
  try {
    const existing = await prisma.clientes.findFirst({
      where: {
        [campo]: valor,
        ...(excludeId ? { id_cliente: { not: excludeId } } : {}),
        OR: [{ estado: "Activo" }, { estado: null }]
      }
    });
    return !!existing;
  } catch (error) {
    console.error("Error checking existence:", error);
    return false;
  }
}
