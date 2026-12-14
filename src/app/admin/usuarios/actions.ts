"use server";

import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";

const DEMO_PROTECTED_USER = "admin@demo.com";

function isDemoProtectedUser(usuario?: string | null) {
  return (usuario || "").trim().toLowerCase() === DEMO_PROTECTED_USER;
}

export async function getUsuarios() {
  try {
    const usuarios = await prisma.usuarios.findMany({
      include: {
        UsuariosTiendas: {
          include: {
            Tienda: true,
          },
        },
      },
    });
    return { success: true, data: usuarios };
  } catch (error: any) {
    console.error("Error fetching usuarios:", error);
    return { success: false, error: "No se pudieron cargar los usuarios" };
  }
}

export async function getDistinctRoles() {
  try {
    const roles = await prisma.usuarios.findMany({
      select: { rol: true },
      distinct: ['rol'],
    });
    return { success: true, data: roles.map((r) => r.rol).filter(Boolean) as string[] };
  } catch (error: any) {
    console.error("Error fetching roles:", error);
    return { success: false, error: "No se pudieron cargar los roles" };
  }
}

export async function createUsuario(data: any) {
  try {
    const { usuario, password, rol, estado, tiendaId, permisos } = data;

    // Verificar si el nombre de usuario ya existe
    const existe = await prisma.usuarios.findUnique({
      where: { usuario: usuario }
    });

    if (existe) {
      return { success: false, error: "El nombre de usuario ya existe" };
    }

    // Validar PIN de 4 a 6 dígitos
    if (!password || !/^\d{4,6}$/.test(password)) {
      return { success: false, error: "La contraseña/PIN debe ser numérica y tener entre 4 y 6 dígitos." };
    }

    // Verificar que la contraseña no sea igual a la de ningún otro usuario (Requisito estricto de seguridad)
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });
    for (const u of todosLosUsuarios) {
      if (u.password_hash && u.password_hash.startsWith('$2')) {
        try {
          if (bcrypt.compareSync(password, u.password_hash)) {
            return { success: false, error: "Por motivos de seguridad, este PIN no es admitido, intenta con uno diferente." };
          }
        } catch(e) {
          console.error("Error comparando hash para usuario", u.id_usuario);
        }
      }
    }

    // 2. Encriptar contraseña
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);

    // 3. Crear usuario
    const newUser = await prisma.usuarios.create({
      data: {
        usuario: usuario,
        password_hash: hash,
        pin: password,
        rol: data.rol || "Tecnico",
        estado: data.estado || "Activo",
        permisos: permisos || "{}",
        UsuariosTiendas: data.tiendaId ? {
          create: {
            IdTienda: data.tiendaId
          }
        } : undefined
      },
    });

    revalidatePath("/admin/usuarios");
    return { success: true, data: newUser };
  } catch (error: any) {
    console.error("Error creating usuario:", error);
    return { success: false, error: "Error al crear el usuario." };
  }
}

export async function updateUsuario(id: number, data: any) {
  try {
    const { password, id: _id, permisos, tiendaId, ...otherData } = data;

    const existingUser = await prisma.usuarios.findUnique({
      where: { id_usuario: id },
      select: { id_usuario: true, usuario: true, estado: true }
    });

    if (existingUser && isDemoProtectedUser(existingUser.usuario)) {
      if (password && String(password).trim() !== "") {
        return {
          success: false,
          error: "No se puede cambiar la contraseña de admin@demo.com en Modo Demostración."
        };
      }
      if (otherData.usuario && !isDemoProtectedUser(otherData.usuario)) {
        return {
          success: false,
          error: "No se puede renombrar la cuenta admin@demo.com en Modo Demostración."
        };
      }
      if (otherData.estado && otherData.estado !== "Activo") {
        return {
          success: false,
          error: "No se puede suspender ni eliminar la cuenta admin@demo.com en Modo Demostración."
        };
      }
    }
    
    // Validar PIN si se provee
    if (password && !/^\d{4,6}$/.test(password)) {
      return { success: false, error: "La contraseña/PIN debe ser numérica y tener entre 4 y 6 dígitos." };
    }

    // Verificar que la contraseña no sea igual a la de ningún otro usuario
    if (password) {
      const todosLosUsuarios = await prisma.usuarios.findMany({
        where: { 
          password_hash: { not: '' },
          id_usuario: { not: id } // Excluir al mismo usuario
        }
      });
      for (const u of todosLosUsuarios) {
        if (u.password_hash && u.password_hash.startsWith('$2')) {
          try {
            if (bcrypt.compareSync(password, u.password_hash)) {
              return { success: false, error: "Por motivos de seguridad, este PIN no es admitido, intenta con uno diferente." };
            }
          } catch(e) {
            console.error("Error comparando hash para usuario", u.id_usuario);
          }
        }
      }
    }

    const updateData: any = { ...otherData };
    if (password) {
      const salt = await bcrypt.genSalt(10);
      updateData.password_hash = await bcrypt.hash(password, salt);
      updateData.pin = password;
    }
    
    if (permisos !== undefined) {
      updateData.permisos = permisos;
    }
    
    const updatedUser = await prisma.usuarios.update({
      where: { id_usuario: id },
      data: updateData,
    });

    // Actualizar tienda si se provee
    if (tiendaId) {
      // Eliminar actuales y agregar nuevo
      await prisma.usuariosTiendas.deleteMany({
        where: { IdUsuario: id }
      });
      await prisma.usuariosTiendas.create({
        data: {
          IdUsuario: id,
          IdTienda: tiendaId
        }
      });
    }

    revalidatePath("/admin/usuarios");
    return { success: true, data: updatedUser };
  } catch (error: any) {
    console.error("Error updating usuario:", error);
    return { success: false, error: "Error al actualizar el usuario: " + (error.message || String(error)) };
  }
}

export async function toggleEstadoUsuario(id: number, estadoActual: string) {
  try {
    const existingUser = await prisma.usuarios.findUnique({
      where: { id_usuario: id },
      select: { usuario: true }
    });

    if (existingUser && isDemoProtectedUser(existingUser.usuario)) {
      return {
        success: false,
        error: "No se puede suspender ni eliminar la cuenta admin@demo.com en Modo Demostración."
      };
    }

    const nuevoEstado = estadoActual === "Activo" ? "Inactivo" : "Activo";
    await prisma.usuarios.update({
      where: { id_usuario: id },
      data: { estado: nuevoEstado },
    });
    
    revalidatePath("/admin/usuarios");
    return { success: true };
  } catch (error: any) {
    console.error("Error toggling estado:", error);
    return { success: false, error: "Error al cambiar estado." };
  }
}

export async function deleteUsuario(id: number) {
  try {
    const existingUser = await prisma.usuarios.findUnique({
      where: { id_usuario: id },
      select: { usuario: true }
    });

    if (existingUser && isDemoProtectedUser(existingUser.usuario)) {
      return {
        success: false,
        error: "No se puede eliminar la cuenta admin@demo.com en Modo Demostración."
      };
    }

    await prisma.usuarios.update({
      where: { id_usuario: id },
      data: { estado: "Inactivo" },
    });

    revalidatePath("/admin/usuarios");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting usuario:", error);
    return { success: false, error: "Error al eliminar el usuario." };
  }
}
