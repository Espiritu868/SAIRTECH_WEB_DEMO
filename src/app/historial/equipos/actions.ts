"use server";

import { prisma } from "@/lib/prisma";
import { formatHN } from "@/lib/timezone";

export async function getHistorialEquipos(storeId: number, query: string, filter: string) {
  try {
    const term = query.trim().toLowerCase();
    
    // Filtro básico de órdenes en esa tienda
    let whereClause: any = {
      IdTienda: storeId,
      eliminado: filter === 'papelera' ? true : { not: true },
    };

    const searchWords = term.split(' ').filter(w => w.length > 0);
    if (searchWords.length > 0) {
      whereClause.AND = searchWords.map(word => ({
        OR: [
          { id_orden: isNaN(Number(term)) ? undefined : Number(term) },
          { problema_reportado: { contains: word } },
          { trabajo_realizado: { contains: word } },
          {
            Equipo: {
              OR: [
                { modelo: { contains: word } },
                { imei_serie: { contains: word } },
                {
                  Cliente: {
                    OR: [
                      { nombre: { contains: word } },
                      { apellido: { contains: word } },
                      { numero_identidad: { contains: word } }
                    ]
                  }
                }
              ]
            }
          }
        ]
      }));
    }

    if (filter === 'pendientes') {
      whereClause.estado = { not: 'Entregado' };
    } else if (filter === 'entregados') {
      whereClause.estado = 'Entregado';
    }

    const [ordenes, tienda, usuarios] = await Promise.all([
      prisma.ordenes_Reparacion.findMany({
        where: whereClause,
        include: {
          Equipo: {
            include: {
              Cliente: true,
              Marca: true,
              Tipo: true
            }
          },
          Usuario: true,
          UsuarioRecibe: true,
          Tienda: true
        },
        orderBy: { id_orden: 'desc' }
      }),
      prisma.tiendas.findUnique({
        where: { IdTienda: storeId }
      }),
      prisma.usuarios.findMany({
        where: { estado: 'Activo' },
        select: { id_usuario: true, usuario: true, rol: true },
        orderBy: { usuario: 'asc' }
      })
    ]);

    const data = ordenes.map((o: any) => {
      // Extraer técnico de trabajo_realizado como fallback si la orden es histórica y no tenía id_usuario_recibe
      let tecnicoFallback = null;
      if (o.trabajo_realizado) {
        const match = o.trabajo_realizado.match(/por:\s*([A-Za-z0-9_-]+)/i);
        if (match && match[1]) {
          tecnicoFallback = match[1].trim();
        }
      }

      const nombreTecnicoRecibe = o.UsuarioRecibe?.usuario || tecnicoFallback || null;
      const nombreUsuarioEntrega = o.Usuario?.usuario || null;

      return {
        id_orden: o.id_orden,
        fecha_ingreso: o.fecha_ingreso,
        estado: o.estado,
        costo: Number(o.costo),
        problema_reportado: o.problema_reportado,
        trabajo_realizado: o.trabajo_realizado,
        seguridad_dispositivo: o.seguridad_dispositivo,
        fecha_entrega: o.fecha_entrega,
        eliminado: o.eliminado,
        id_usuario_recibe: o.id_usuario_recibe,
        id_usuario_entrega: o.id_usuario_entrega,
        usuario_recibe: nombreTecnicoRecibe,
        usuario_entrega: nombreUsuarioEntrega,
        tienda: o.Tienda ? {
          IdTienda: o.Tienda.IdTienda,
          Nombre: o.Tienda.Nombre,
          propietario: o.Tienda.propietario,
          rtn: o.Tienda.rtn,
          Direccion: o.Tienda.Direccion,
          Telefono: o.Tienda.Telefono,
          telefono_secundario: o.Tienda.telefono_secundario,
          correo_electronico: o.Tienda.correo_electronico,
          facebook: o.Tienda.facebook,
          instagram: o.Tienda.instagram,
          tiktok: o.Tienda.tiktok,
          politicas_garantia: o.Tienda.politicas_garantia,
          mensaje_ticket_taller: o.Tienda.mensaje_ticket_taller
        } : null,
        equipo: {
          id_equipo: o.Equipo.id_equipo,
          modelo: o.Equipo.modelo,
          imei_serie: o.Equipo.imei_serie,
          tipo: o.Equipo.Tipo?.nombre_tipo || '',
          marca: o.Equipo.Marca?.nombre_marca || ''
        },
        cliente: {
          id_cliente: o.Equipo.Cliente.id_cliente,
          nombre: o.Equipo.Cliente.nombre || '',
          apellido: o.Equipo.Cliente.apellido || '',
          nombre_completo: [o.Equipo.Cliente.nombre, o.Equipo.Cliente.apellido]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
          telefono: o.Equipo.Cliente.telefono,
          identidad: o.Equipo.Cliente.numero_identidad
        }
      };
    });

    return { success: true, data, tienda, usuarios };
  } catch (error) {
    console.error("Error obteniendo historial de equipos:", error);
    return { success: false, error: "Error al cargar el historial" };
  }
}

// BCRYPT para validar contraseña (importado en el scope global si es necesario, pero lo haremos inline)
import bcrypt from 'bcryptjs';

export async function updateOrdenReparacion(data: {
  id_orden: number;
  problema_reportado: string;
  trabajo_realizado: string;
  costo: number;
  estado: string;
  clave: string;
  eliminado: boolean;
  password_validacion: string;
  id_usuario_recibe?: number | null;
}) {
  try {
    // 1. Validar Usuario por Contraseña
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });
    
    let usuarioModificador = null;
    for (const u of todosLosUsuarios) {
      if (u.password_hash && bcrypt.compareSync(data.password_validacion, u.password_hash)) {
        usuarioModificador = u;
        break;
      }
    }

    if (!usuarioModificador) {
      return { success: false, error: "Contraseña de autorización incorrecta" };
    }

    // 2. Obtener orden actual para anexar log al trabajo realizado
    const ordenActual = await prisma.ordenes_Reparacion.findUnique({
      where: { id_orden: data.id_orden }
    });

    if (!ordenActual) return { success: false, error: "Orden no encontrada" };

    const fechaStr = formatHN(new Date());
    const logFirma = `\n\n[Modificado por: ${usuarioModificador.usuario} el ${fechaStr}]`;
    
    // Si el trabajo realizado ya contiene la firma, no la duplicamos, o simplemente lo agregamos al final.
    let nuevoTrabajo = data.trabajo_realizado.trim() + logFirma;

    const idRecibeFinal = data.id_usuario_recibe !== undefined
      ? data.id_usuario_recibe
      : (ordenActual.id_usuario_recibe || usuarioModificador.id_usuario);

    const actualizada = await prisma.ordenes_Reparacion.update({
      where: { id_orden: data.id_orden },
      data: {
        problema_reportado: data.problema_reportado,
        trabajo_realizado: nuevoTrabajo,
        costo: data.costo,
        estado: data.estado,
        seguridad_dispositivo: data.clave,
        eliminado: data.eliminado,
        id_usuario_recibe: idRecibeFinal
      }
    });

    return { success: true, data: actualizada };

  } catch (error: any) {
    console.error("Error al actualizar la orden:", error);
    return { success: false, error: error.message || "Error al actualizar la orden" };
  }
}
