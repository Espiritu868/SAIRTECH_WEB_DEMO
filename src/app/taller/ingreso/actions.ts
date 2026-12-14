"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";

export async function getTiposMarcas() {
  try {
    const tipos = await prisma.tipos_Equipo.findMany({
      include: {
        Marcas: true
      },
      orderBy: { nombre_tipo: 'asc' }
    });
    return { success: true, data: tipos };
  } catch (error: any) {
    console.error("Error al obtener tipos y marcas:", error);
    return { success: false, error: error.message };
  }
}

export async function searchClientes(query: string) {
  try {
    if (!query || query.trim().length === 0) {
      // If no query, return the latest 50 clients (LIFO)
      const recentClients = await prisma.clientes.findMany({
        where: { estado: "Activo" },
        take: 50,
        orderBy: { id_cliente: 'desc' }
      });
      return { success: true, data: recentClients };
    }

    const searchWords = query.trim().split(/\s+/).filter(w => w.length > 0);

    const clientes = await prisma.clientes.findMany({
      where: {
        estado: "Activo",
        ...(searchWords.length > 0 ? {
          AND: searchWords.map(word => ({
            OR: [
              { nombre: { contains: word } },
              { apellido: { contains: word } },
              { numero_identidad: { contains: word } },
              { telefono: { contains: word } }
            ]
          }))
        } : {})
      },
      take: 50,
      orderBy: { id_cliente: 'desc' }
    });
    return { success: true, data: clientes };
  } catch (error: any) {
    console.error("Error buscando clientes:", error);
    return { success: false, error: error.message };
  }
}

export async function crearTipoEquipo(nombre_tipo: string) {
  try {
    const nuevoTipo = await prisma.tipos_Equipo.create({
      data: { nombre_tipo: nombre_tipo.toUpperCase() }
    });
    return { success: true, data: nuevoTipo };
  } catch (error: any) {
    console.error("Error al crear tipo de equipo:", error);
    return { success: false, error: "Error al crear tipo de equipo" };
  }
}

export async function crearMarca(nombre_marca: string, id_tipo: number) {
  try {
    const nuevaMarca = await prisma.marcas.create({
      data: {
        nombre_marca: nombre_marca.toUpperCase(),
        id_tipo
      }
    });
    return { success: true, data: nuevaMarca };
  } catch (error: any) {
    console.error("Error al crear marca:", error);
    return { success: false, error: "Error al crear marca" };
  }
}

export async function guardarIngreso(formData: any, idTienda: number) {
  try {
    const passwordValidacion = formData.passwordValidacion;
    if (!passwordValidacion) throw new Error("Contraseña de validación requerida");

    // Verificar credenciales del usuario con bcrypt
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });

    let usuario = null;
    for (const u of todosLosUsuarios) {
      if (u.password_hash && bcrypt.compareSync(passwordValidacion, u.password_hash)) {
        usuario = u;
        break;
      }
    }

    if (!usuario) {
      return { success: false, error: "Contraseña incorrecta" };
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Crear el equipo registrado
      const equipo = await tx.equipos_Registrados.create({
        data: {
          IdTienda: idTienda,
          id_cliente: formData.id_cliente,
          id_tipo: parseInt(formData.id_tipo),
          id_marca: parseInt(formData.id_marca),
          modelo: formData.modelo.toUpperCase(),
          imei_serie: formData.imei_serie || null,
        },
        include: {
          Cliente: true,
          Marca: true,
          Tipo: true
        }
      });

      // 2. Crear la orden de reparación
      const orden = await tx.ordenes_Reparacion.create({
        data: {
          IdTienda: idTienda,
          id_equipo: equipo.id_equipo,
          problema_reportado: formData.problema_reportado,
          trabajo_realizado: formData.trabajo_realizado || null,
          costo: parseFloat(formData.costo) || 0,
          estado: formData.estado,
          id_usuario_recibe: usuario.id_usuario,
          seguridad_dispositivo: formData.seguridad_dispositivo || "Sin Clave",
          eliminado: false,
        }
      });

      return { equipo, orden };
    });

    const store = await prisma.tiendas.findUnique({ where: { IdTienda: idTienda } });

    revalidatePath("/taller");
    return { 
      success: true, 
      data: { 
        ...result, 
        store, 
        cajero: usuario.usuario
      } 
    };
  } catch (error: any) {
    console.error("Error en guardarIngreso:", error);
    return { success: false, error: error.message || "Error al procesar el ingreso" };
  }
}

export async function crearClienteRapido(nombre: string, identidad: string, telefono: string) {
  try {
    const nuevoCliente = await prisma.clientes.create({
      data: {
        nombre: nombre.toUpperCase(),
        apellido: "",
        numero_identidad: identidad || null,
        telefono: telefono || null,
        estado: 'Activo'
      }
    });
    return { success: true, data: nuevoCliente };
  } catch (error: any) {
    console.error("Error al crear cliente:", error);
    return { success: false, error: "Error al crear cliente" };
  }
}
