"use server";

import { prisma } from "@/lib/prisma";
import { logError } from "@/lib/logger";

export async function getLogs(limit: number = 100) {
  try {
    const logs = await prisma.log_Errores.findMany({
      orderBy: { fecha: 'desc' },
      take: limit
    });
    return { success: true, data: logs };
  } catch (error: any) {
    // Si falla obtener los logs, usamos un console.error básico
    console.error("Fallo al obtener el log de errores:", error);
    return { success: false, error: error.message };
  }
}

export async function clearLogs() {
  try {
    await prisma.log_Errores.deleteMany({});
    return { success: true };
  } catch (error: any) {
    await logError("Administración de Logs", "Error al intentar limpiar el historial de errores", error);
    return { success: false, error: error.message };
  }
}
