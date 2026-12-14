"use server";

import { prisma } from "@/lib/prisma";

export type EstadoResultadoEscaneo = "PENDIENTE" | "OK" | "EXCEDIDO" | "NO_ENCONTRADO";

export interface EscaneoPendienteItem {
  id: number;
  codigo_barras: string;
}

export interface ResultadoEscaneoItem {
  id: number;
  codigo_barras: string;
  procesado: boolean;
  estado_resultado: EstadoResultadoEscaneo;
  mensaje_resultado: string | null;
}

/**
 * Inserta un código de barras escaneado desde el navegador móvil en la cola de la sesión
 * con estado inicial 'PENDIENTE'.
 * Aprovecha para limpiar registros huérfanos con más de 2 horas de antigüedad.
 */
export async function enviarEscaneoMovil(sessionId: string, codigo: string) {
  try {
    const cleanSession = (sessionId || "").trim();
    const cleanCode = (codigo || "").trim();

    if (!cleanSession || !cleanCode) {
      return { success: false, error: "Sesión o código de barras inválido." };
    }

    // Limpieza ligera asíncrona de registros antiguos (> 24 horas)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await prisma.escaneos_Moviles
      .deleteMany({
        where: {
          fecha_creacion: { lt: twentyFourHoursAgo },
        },
      })
      .catch(() => {});

    const record = await prisma.escaneos_Moviles.create({
      data: {
        session_id: cleanSession,
        codigo_barras: cleanCode,
        procesado: false,
      },
    });

    // Asegurar estado_resultado = 'PENDIENTE' vía SQL parametrizado (compatible en caliente con singleton Prisma en memoria)
    await prisma.$executeRaw`
      UPDATE [dbo].[Escaneos_Moviles]
      SET [estado_resultado] = 'PENDIENTE', [mensaje_resultado] = N'Esperando confirmación de la PC...'
      WHERE [id] = ${record.id}
    `;

    return { success: true, id: record.id };
  } catch (error: any) {
    console.error("Error en enviarEscaneoMovil:", error);
    return {
      success: false,
      error: "No se pudo registrar el escaneo: " + (error?.message || "Error desconocido"),
    };
  }
}

/**
 * Consulta los escaneos pendientes (procesado: false) de una sesión,
 * los marca atómicamente como procesados (procesado: true) dentro de una transacción
 * y devuelve los registros { id, codigo_barras } en estricto orden cronológico.
 */
export async function obtenerEscaneosPendientes(sessionId: string) {
  try {
    const cleanSession = (sessionId || "").trim();
    if (!cleanSession) {
      return {
        success: false,
        pendientes: [] as EscaneoPendienteItem[],
        codigos: [] as string[],
        error: "Sesión vacía.",
      };
    }

    const pendientes = await prisma.$transaction(async (tx) => {
      const rows = await tx.escaneos_Moviles.findMany({
        where: {
          session_id: cleanSession,
          procesado: false,
          codigo_barras: {
            not: "__PING_RECONEXION__",
          },
        },
        orderBy: [{ fecha_creacion: "asc" }, { id: "asc" }],
      });

      if (rows.length === 0) {
        return [] as EscaneoPendienteItem[];
      }

      const ids = rows.map((p) => p.id);
      await tx.escaneos_Moviles.updateMany({
        where: {
          id: { in: ids },
        },
        data: {
          procesado: true,
        },
      });

      return rows.map((p) => ({
        id: p.id,
        codigo_barras: p.codigo_barras,
      }));
    });

    return {
      success: true,
      pendientes,
      codigos: pendientes.map((p) => p.codigo_barras),
    };
  } catch (error: any) {
    console.error("Error en obtenerEscaneosPendientes:", error);
    return {
      success: false,
      pendientes: [] as EscaneoPendienteItem[],
      codigos: [] as string[],
      error: "Error consultando escaneos pendientes: " + (error?.message || "Error desconocido"),
    };
  }
}

/**
 * Reporta desde la Laptop el veredicto real del escaneo ('OK', 'EXCEDIDO', 'NO_ENCONTRADO')
 * junto con el mensaje descriptivo (ej. "Cargador Samsung (2 / 5)") para que el celular lo muestre en vivo.
 */
export async function reportarResultadoEscaneo(
  id: number,
  estado: "OK" | "EXCEDIDO" | "NO_ENCONTRADO",
  mensaje: string
) {
  try {
    if (!id) return { success: false };
    const cleanMsg = (mensaje || "").slice(0, 250);

    await prisma.$executeRaw`
      UPDATE [dbo].[Escaneos_Moviles]
      SET [estado_resultado] = ${estado},
          [mensaje_resultado] = ${cleanMsg},
          [procesado] = 1
      WHERE [id] = ${Number(id)}
    `;

    return { success: true };
  } catch (error: any) {
    console.error("Error en reportarResultadoEscaneo:", error);
    return { success: false, error: error?.message || "Error al reportar resultado" };
  }
}

/**
 * Consulta desde el celular el estado y mensaje de resultado de uno o varios escaneos por su ID.
 */
export async function consultarResultadosEscaneos(ids: number[]) {
  try {
    const cleanIds = (ids || []).map((n) => Number(n)).filter((n) => !isNaN(n) && n > 0);
    if (cleanIds.length === 0) {
      return { success: true, resultados: [] as ResultadoEscaneoItem[] };
    }

    const idListSql = cleanIds.join(",");
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: number;
        codigo_barras: string;
        procesado: boolean | number;
        estado_resultado: string | null;
        mensaje_resultado: string | null;
      }>
    >(`
      SELECT
        [id],
        [codigo_barras],
        [procesado],
        ISNULL([estado_resultado], 'PENDIENTE') AS [estado_resultado],
        [mensaje_resultado]
      FROM [dbo].[Escaneos_Moviles]
      WHERE [id] IN (${idListSql})
    `);

    const resultados: ResultadoEscaneoItem[] = rows.map((r) => ({
      id: Number(r.id),
      codigo_barras: r.codigo_barras,
      procesado: Boolean(r.procesado),
      estado_resultado: (r.estado_resultado as EstadoResultadoEscaneo) || "PENDIENTE",
      mensaje_resultado: r.mensaje_resultado,
    }));

    return { success: true, resultados };
  } catch (error: any) {
    console.error("Error en consultarResultadosEscaneos:", error);
    return {
      success: false,
      resultados: [] as ResultadoEscaneoItem[],
      error: error?.message || "Error consultando resultados",
    };
  }
}

/**
 * Limpia automáticamente los registros de Escaneos_Moviles con más de 24 horas de antigüedad
 * al vincular/iniciar una sesión nueva o al desconectar.
 */
export async function limpiarSesionEscaneoMovil(sessionId?: string) {
  try {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (sessionId && sessionId.trim()) {
      await prisma.escaneos_Moviles.deleteMany({
        where: {
          OR: [
            { session_id: sessionId.trim(), procesado: true },
            { fecha_creacion: { lt: twentyFourHoursAgo } },
          ],
        },
      });
    } else {
      await prisma.escaneos_Moviles.deleteMany({
        where: {
          fecha_creacion: { lt: twentyFourHoursAgo },
        },
      });
    }
    return { success: true };
  } catch (error) {
    return { success: false };
  }
}

export interface SolicitudReconexionMovil {
  id: number;
  session_id: string;
  fecha_creacion: Date;
}

/**
 * Envía desde el celular un ping de reconexión ('__PING_RECONEXION__') para que la laptop
 * muestre un aviso tipo emparejamiento Bluetooth y se conecte a esta misma sesión sin re-escanear QR.
 */
export async function solicitarReconexionMovil(sessionId: string) {
  try {
    const cleanSession = (sessionId || "").trim();
    if (!cleanSession) {
      return { success: false, error: "Sesión inválida." };
    }

    // Marcar como procesados pings anteriores pendientes de esta misma sesión para evitar duplicados
    await prisma.escaneos_Moviles
      .updateMany({
        where: {
          session_id: cleanSession,
          codigo_barras: "__PING_RECONEXION__",
          procesado: false,
        },
        data: {
          procesado: true,
        },
      })
      .catch(() => {});

    const record = await prisma.escaneos_Moviles.create({
      data: {
        session_id: cleanSession,
        codigo_barras: "__PING_RECONEXION__",
        procesado: false,
      },
    });

    await prisma.$executeRaw`
      UPDATE [dbo].[Escaneos_Moviles]
      SET [estado_resultado] = 'PENDIENTE',
          [mensaje_resultado] = N'Esperando que acepten en la PC...'
      WHERE [id] = ${record.id}
    `;

    return { success: true, id: record.id };
  } catch (error: any) {
    console.error("Error en solicitarReconexionMovil:", error);
    return {
      success: false,
      error: error?.message || "No se pudo solicitar la reconexión.",
    };
  }
}

/**
 * Busca la solicitud de reconexión ('__PING_RECONEXION__') más reciente de los últimos 60 segundos
 * que aún esté pendiente de respuesta (procesado: false).
 */
export async function buscarSolicitudesReconexion() {
  try {
    const sixtySecondsAgo = new Date(Date.now() - 60 * 1000);

    const row = await prisma.escaneos_Moviles.findFirst({
      where: {
        codigo_barras: "__PING_RECONEXION__",
        procesado: false,
        fecha_creacion: {
          gte: sixtySecondsAgo,
        },
      },
      orderBy: [{ fecha_creacion: "desc" }, { id: "desc" }],
    });

    if (!row) {
      return { success: true, solicitud: null as SolicitudReconexionMovil | null };
    }

    return {
      success: true,
      solicitud: {
        id: row.id,
        session_id: row.session_id,
        fecha_creacion: row.fecha_creacion,
      },
    };
  } catch (error: any) {
    console.error("Error en buscarSolicitudesReconexion:", error);
    return {
      success: false,
      solicitud: null as SolicitudReconexionMovil | null,
      error: error?.message || "Error buscando solicitudes de reconexión",
    };
  }
}

/**
 * Responde desde la Laptop a una solicitud de reconexión móvil (Aceptar o Rechazar).
 */
export async function responderReconexionMovil(id: number, aceptar: boolean) {
  try {
    if (!id) return { success: false };
    const estado = aceptar ? "OK" : "NO_ENCONTRADO";
    const mensaje = aceptar ? "Conectado a la PC" : "Conexión rechazada";

    await prisma.$executeRaw`
      UPDATE [dbo].[Escaneos_Moviles]
      SET [procesado] = 1,
          [estado_resultado] = ${estado},
          [mensaje_resultado] = ${mensaje}
      WHERE [id] = ${Number(id)}
    `;

    return { success: true };
  } catch (error: any) {
    console.error("Error en responderReconexionMovil:", error);
    return {
      success: false,
      error: error?.message || "Error al responder solicitud de reconexión",
    };
  }
}
