"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function getCorreosConfig() {
  try {
    const correos = await prisma.correos_Autorizados.findMany({
      orderBy: { id_correo: "asc" }
    });
    return { success: true, data: correos };
  } catch (error: any) {
    console.error("Error al obtener correos:", error);
    return { success: false, error: error.message || "Error al cargar correos" };
  }
}

export async function guardarCorreoConfig(data: {
  id_correo?: number;
  nombre: string;
  email: string;
  recibe_cierre_caja: boolean;
  autoriza_otp: boolean;
  activo: boolean;
}) {
  try {
    const emailNormalizado = data.email.trim().toLowerCase();
    const nombreNormalizado = data.nombre.trim();

    if (!nombreNormalizado) {
      return { success: false, error: "El nombre del destinatario es obligatorio." };
    }

    if (!emailNormalizado || !emailNormalizado.includes("@") || !emailNormalizado.includes(".")) {
      return { success: false, error: "Ingrese un correo electrónico válido." };
    }

    if (!data.recibe_cierre_caja && !data.autoriza_otp) {
      return { success: false, error: "El correo debe tener al menos un rol asignado (Cierre de Caja o Autorización OTP)." };
    }

    if (data.id_correo && data.id_correo > 0) {
      // Actualizar existente
      const updated = await prisma.correos_Autorizados.update({
        where: { id_correo: data.id_correo },
        data: {
          nombre: nombreNormalizado,
          email: emailNormalizado,
          recibe_cierre_caja: data.recibe_cierre_caja,
          autoriza_otp: data.autoriza_otp,
          activo: data.activo
        }
      });
      revalidatePath("/admin/empresa");
      return { success: true, data: updated };
    } else {
      // Verificar duplicados
      const existe = await prisma.correos_Autorizados.findFirst({
        where: { email: emailNormalizado }
      });
      if (existe) {
        return { success: false, error: "Este correo electrónico ya está registrado en el sistema." };
      }

      // Crear nuevo
      const created = await prisma.correos_Autorizados.create({
        data: {
          nombre: nombreNormalizado,
          email: emailNormalizado,
          recibe_cierre_caja: data.recibe_cierre_caja,
          autoriza_otp: data.autoriza_otp,
          activo: data.activo ?? true
        }
      });
      revalidatePath("/admin/empresa");
      return { success: true, data: created };
    }
  } catch (error: any) {
    console.error("Error al guardar correo:", error);
    return { success: false, error: error.message || "Error al guardar el correo" };
  }
}

export async function toggleEstadoCorreo(id_correo: number) {
  try {
    const correo = await prisma.correos_Autorizados.findUnique({
      where: { id_correo }
    });
    if (!correo) return { success: false, error: "Correo no encontrado." };

    // Si se va a desactivar, verificar que no sea el único activo para OTP
    if (correo.activo && correo.autoriza_otp) {
      const otrosActivosOTP = await prisma.correos_Autorizados.count({
        where: { id_correo: { not: id_correo }, activo: true, autoriza_otp: true }
      });
      if (otrosActivosOTP === 0) {
        return { success: false, error: "No puede desactivar este correo porque es el único configurado para autorizar OTPs de seguridad." };
      }
    }

    const updated = await prisma.correos_Autorizados.update({
      where: { id_correo },
      data: { activo: !correo.activo }
    });

    revalidatePath("/admin/empresa");
    return { success: true, data: updated };
  } catch (error: any) {
    console.error("Error al cambiar estado de correo:", error);
    return { success: false, error: error.message };
  }
}

export async function eliminarCorreoConfig(id_correo: number) {
  try {
    // Validar que queden otros correos para OTP
    const totalActivos = await prisma.correos_Autorizados.count({
      where: { id_correo: { not: id_correo }, activo: true, autoriza_otp: true }
    });

    if (totalActivos === 0) {
      return { success: false, error: "No puede eliminar este correo porque debe quedar al menos un correo activo para códigos OTP." };
    }

    await prisma.correos_Autorizados.delete({
      where: { id_correo }
    });

    revalidatePath("/admin/empresa");
    return { success: true };
  } catch (error: any) {
    console.error("Error al eliminar correo:", error);
    return { success: false, error: error.message };
  }
}
