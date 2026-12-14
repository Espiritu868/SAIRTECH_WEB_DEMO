import { prisma } from "./prisma";

export interface CorreoAutorizado {
  id_correo: number;
  nombre: string;
  email: string;
  recibe_cierre_caja: boolean;
  autoriza_otp: boolean;
  activo: boolean;
  fecha_creacion: Date;
}

// Correos de respaldo en caso de emergencia si la BD estuviera vacía
const FALLBACK_EMAILS = [
  "chavesramiresever@gmail.com",
  "selvinhiraetamc@gmail.com",
  "edgardohiraeta4@gmail.com"
];

/**
 * Obtiene las direcciones de correo activas filtradas por propósito.
 * @param tipo 'otp' | 'cierre' | 'todos'
 * @returns Array de strings con los correos electrónicos
 */
export async function getCorreosDestino(tipo: "otp" | "cierre" | "todos" = "todos"): Promise<string[]> {
  try {
    const whereClause: any = { activo: true };
    if (tipo === "otp") {
      whereClause.autoriza_otp = true;
    } else if (tipo === "cierre") {
      whereClause.recibe_cierre_caja = true;
    }

    const rows = await prisma.correos_Autorizados.findMany({
      where: whereClause,
      select: { email: true }
    });

    const emails = rows.map((r) => r.email.trim().toLowerCase()).filter(Boolean);
    if (emails.length > 0) return emails;

    return FALLBACK_EMAILS;
  } catch (error) {
    console.error("Error al obtener correos autorizados de BD:", error);
    return FALLBACK_EMAILS;
  }
}

/**
 * Obtiene los registros completos (id, nombre, email, roles) para dropdowns y tablas de gestión.
 * @param tipo 'otp' | 'cierre' | 'todos'
 */
export async function getCorreosDestinoDetalle(tipo: "otp" | "cierre" | "todos" = "todos") {
  try {
    const whereClause: any = { activo: true };
    if (tipo === "otp") {
      whereClause.autoriza_otp = true;
    } else if (tipo === "cierre") {
      whereClause.recibe_cierre_caja = true;
    }

    const rows = await prisma.correos_Autorizados.findMany({
      where: whereClause,
      orderBy: { id_correo: "asc" }
    });

    if (rows.length > 0) return rows;

    return FALLBACK_EMAILS.map((email, idx) => ({
      id_correo: -(idx + 1),
      nombre: email.split("@")[0],
      email,
      recibe_cierre_caja: true,
      autoriza_otp: true,
      activo: true,
      fecha_creacion: new Date()
    }));
  } catch (error) {
    console.error("Error al obtener detalles de correos autorizados:", error);
    return [];
  }
}
