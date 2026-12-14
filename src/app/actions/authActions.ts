"use server";

import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { createSession } from "@/lib/auth";

export async function authorizeAction(pin: string, requiredPermission?: string) {
  try {
    if (!pin) {
      return { success: false, error: "PIN requerido" };
    }

    const cleanPin = pin.trim();

    // 1. Búsqueda instantánea directa por PIN indexado (0ms)
    let matchedUser = await prisma.usuarios.findFirst({
      where: { pin: cleanPin, estado: 'Activo' }
    });

    // 2. Fallback de auto-migración para usuarios que aún no tienen PIN asignado
    if (!matchedUser) {
      const usuarios = await prisma.usuarios.findMany({
        where: { password_hash: { not: '' }, estado: 'Activo' }
      });
      for (const u of usuarios) {
        if (u.password_hash && bcrypt.compareSync(cleanPin, u.password_hash)) {
          matchedUser = u;
          // Auto-migrar PIN para consultas futuras instantáneas
          prisma.usuarios.update({
            where: { id_usuario: u.id_usuario },
            data: { pin: cleanPin }
          }).catch(console.error);
          break;
        }
      }
    }

    if (!matchedUser) {
      return { success: false, error: "PIN incorrecto o usuario inactivo" };
    }

    // Si es Administrador, tiene acceso a todo por defecto en este modelo, 
    // pero también podemos revisar el JSON de permisos.
    // Lo más seguro es que el script ya le asignó todos los permisos al Administrador.
    let permisos: any = {};
    try {
      permisos = JSON.parse(matchedUser.permisos || "{}");
    } catch(e) {}

    // Si se requiere un permiso específico, validarlo:
    // El usuario debe ser Administrador O tener el permiso explícito habilitado en su ACL
    if (requiredPermission) {
      const isAuditoriaAction = requiredPermission === 'autorizar_auditoria' || requiredPermission === 'permiso_auditoria';
      const hasPermission = matchedUser.rol === 'Administrador' || 
                            Boolean(permisos[requiredPermission]) ||
                            (isAuditoriaAction && (Boolean(permisos['autorizar_auditoria']) || Boolean(permisos['permiso_auditoria'])));

      if (!hasPermission) {
        return { success: false, error: "No tienes permisos para autorizar esta acción" };
      }
    }

    // Sincronizar la sesión activa con el usuario que acaba de autorizar por PIN
    try {
      await createSession(
        matchedUser.id_usuario,
        matchedUser.usuario,
        matchedUser.rol || "Tecnico"
      );
    } catch (sessionErr) {
      console.warn("No se pudo actualizar cookie de sesión en authorizeAction:", sessionErr);
    }

    return { 
      success: true, 
      user: {
        id: matchedUser.id_usuario,
        nombre: matchedUser.usuario,
        rol: matchedUser.rol,
        permisos: permisos
      } 
    };

  } catch (error) {
    console.error("Error validando PIN:", error);
    return { success: false, error: "Error de servidor al validar PIN" };
  }
}
