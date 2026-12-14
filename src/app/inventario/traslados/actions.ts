"use server";

import { prisma } from "@/lib/prisma";
import crypto from 'crypto';
import { getCorreosDestino, getCorreosDestinoDetalle } from "@/lib/notificaciones";
import { getSession } from "@/lib/auth";

const OTP_MAX_AGE_MS = 10 * 60 * 1000;

function validarOtpTraslado(otpCode: string, hash: string, timestamp: number): string | null {
  const ts = Number(timestamp);
  const elapsed = Date.now() - ts;
  if (!Number.isFinite(ts) || ts <= 0 || elapsed < -5000 || elapsed > OTP_MAX_AGE_MS) {
    return "El código OTP ha expirado, solicita uno nuevo.";
  }

  const SECRET = process.env.OTP_SECRET || 'sairtech_secure_otp_key_2026';
  const cleanOtp = (otpCode || '').toString().trim();
  const expectedHash = crypto.createHmac('sha256', SECRET).update(`${cleanOtp}:${timestamp}`).digest('hex');

  if (hash !== expectedHash) {
    return "Código OTP inválido o expirado. Verifique el código de 6 dígitos recibido por correo.";
  }

  return null;
}

async function requireSessionUser() {
  const session = await getSession();
  const userId = session?.userId ? Number(session.userId) : 0;
  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }
  return prisma.usuarios.findUnique({
    where: { id_usuario: userId },
    select: { id_usuario: true, usuario: true }
  });
}

export async function getCorreosParaTrasladosOTP() {
  try {
    const data = await getCorreosDestinoDetalle('otp');
    return { success: true, data };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function solicitarOTPTraslado(email: string, sessionId: string) {
  try {
    const emailNorm = email.trim().toLowerCase();
    const adminEmails = await getCorreosDestino('otp');
    if (!adminEmails.includes(emailNorm)) {
      return { success: false, error: "Correo no autorizado para autorizar traslados." };
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const timestamp = Date.now();
    const SECRET = process.env.OTP_SECRET || 'sairtech_secure_otp_key_2026';
    const otpHash = crypto.createHmac('sha256', SECRET).update(`${otp}:${timestamp}`).digest('hex');

    // Modo Demostración: se omite el envío SMTP real y se devuelve el OTP para mostrarlo en pantalla
    return { success: true, hash: otpHash, timestamp: timestamp, demoOtp: otp };
  } catch (error: any) {
    return { success: false, error: "Error de servidor al solicitar OTP." };
  }
}

// Obtener todas las tiendas excepto la actual (para destino)
export async function getTiendasDestino(currentStoreId: number) {
  try {
    const tiendas = await prisma.tiendas.findMany({
      where: {
        IdTienda: { not: currentStoreId },
        Estado: "Activo"
      },
      select: {
        IdTienda: true,
        Nombre: true
      },
      orderBy: { Nombre: 'asc' }
    });
    return { success: true, data: tiendas };
  } catch (error: any) {
    console.error("Error obteniendo tiendas destino:", error);
    return { success: false, error: "No se pudieron obtener las tiendas." };
  }
}

// Buscar un producto en TODAS las tiendas para ver dónde hay stock
export async function searchGlobalStock(id_producto: number) {
  try {
    const [inventarios, producto] = await Promise.all([
      prisma.inventarioTiendas.findMany({
        where: {
          id_producto,
          stock: { gt: 0 }
        },
        include: {
          Tienda: {
            select: { Nombre: true, IdTienda: true }
          }
        },
        orderBy: { stock: 'desc' }
      }),
      prisma.productos.findUnique({
        where: { id_producto },
        select: {
          es_variable: true,
          Variantes: {
            where: { OR: [{ eliminado: false }, { eliminado: null }] },
            select: {
              id_variante: true,
              nombre_variante: true,
              codigo_barras: true,
              Inventarios: {
                where: { stock: { gt: 0 } },
                include: {
                  Tienda: { select: { Nombre: true, IdTienda: true } }
                }
              }
            }
          }
        }
      })
    ]);

    const data: any[] = inventarios.map(inv => ({
      tiendaId: inv.IdTienda,
      tienda: inv.Tienda.Nombre,
      stock: inv.stock,
      es_variante: false
    }));

    // Si tiene variantes con stock en tiendas, agregarlas
    if (producto?.Variantes && producto.Variantes.length > 0) {
      for (const v of producto.Variantes) {
        for (const invV of v.Inventarios) {
          data.push({
            tiendaId: invV.IdTienda,
            tienda: `${invV.Tienda.Nombre} (${v.nombre_variante})`,
            nombre_tienda: invV.Tienda.Nombre,
            stock: invV.stock,
            id_variante: v.id_variante,
            nombre_variante: v.nombre_variante,
            codigo_variante: v.codigo_barras || `VAR${v.id_variante}`,
            es_variante: true
          });
        }
      }
    }

    return { success: true, data };
  } catch (error: any) {
    console.error("Error en búsqueda global:", error);
    return { success: false, error: "Error consultando stock global." };
  }
}

export type TrasladoItem = {
  id_producto?: number;
  id_variante?: number;
  id_pantalla?: number;
  cantidad: number;
  tipo: 'estandar' | 'knijico';
};

// Procesar el carrito de traslados con transacción
export async function procesarTraslado(
  idTiendaOrigen: number,
  idTiendaDestino: number,
  idUsuarioEmisor: number,
  nota: string,
  items: (TrasladoItem & { nombre?: string })[],
  otpCode: string,
  hash: string,
  timestamp: number
) {
  try {
    if (!items || items.length === 0) return { success: false, error: "El carrito está vacío." };
    if (!idTiendaOrigen || !idTiendaDestino || idTiendaOrigen === idTiendaDestino) {
      return { success: false, error: "Seleccione una sucursal de origen y destino válidas y diferentes." };
    }

    const otpError = validarOtpTraslado(otpCode, hash, timestamp);
    if (otpError) {
      return { success: false, error: otpError };
    }

    // 1. Validar usuario emisor estrictamente desde la sesión activa
    const sessionUser = await requireSessionUser();
    if (!sessionUser) {
      return { success: false, error: "Sesión expirada o no autorizada. Inicie sesión nuevamente." };
    }
    const validUserId = sessionUser.id_usuario;

    // 2. Consolidar items duplicados en el carrito si los hubiera
    const knijicoMap = new Map<number, { item: TrasladoItem & { nombre?: string }; cantidad: number }>();
    const estandarMap = new Map<string, { item: TrasladoItem & { nombre?: string }; cantidad: number; idProducto: number; idVariante?: number }>();

    for (const item of items) {
      if (item.tipo === 'knijico' && item.id_pantalla) {
        const existing = knijicoMap.get(item.id_pantalla);
        if (existing) {
          existing.cantidad += item.cantidad;
        } else {
          knijicoMap.set(item.id_pantalla, { item, cantidad: item.cantidad });
        }
      } else if (item.tipo === 'estandar' && item.id_producto) {
        const key = `${item.id_producto}_${item.id_variante || 0}`;
        const existing = estandarMap.get(key);
        if (existing) {
          existing.cantidad += item.cantidad;
        } else {
          estandarMap.set(key, { item, cantidad: item.cantidad, idProducto: item.id_producto, idVariante: item.id_variante });
        }
      }
    }

    const knijicoIds = Array.from(knijicoMap.keys()).sort((a, b) => a - b);
    const variantIds = Array.from(new Set(
      Array.from(estandarMap.values()).filter(e => !!e.idVariante).map(e => e.idVariante!)
    )).sort((a, b) => a - b);
    const allProductIds = Array.from(new Set(
      Array.from(estandarMap.values()).map(e => e.idProducto)
    )).sort((a, b) => a - b);

    // 3. Ejecutar lecturas, validaciones de stock, creación de traslado, movimiento y Kardex dentro de una única transacción atómica
    const traslado = await prisma.$transaction(async (tx) => {
      const [
        invOrigenKnijico,
        invOrigenEstandar,
        invOrigenVariantes,
        variantDetails,
        invDestinoKnijico,
        invDestinoEstandar,
        invDestinoVariantes
      ] = await Promise.all([
        knijicoIds.length > 0 ? tx.inventario_Knijico.findMany({
          where: { IdTienda: idTiendaOrigen, id_pantalla: { in: knijicoIds } }
        }) : [],
        allProductIds.length > 0 ? tx.inventarioTiendas.findMany({
          where: { IdTienda: idTiendaOrigen, id_producto: { in: allProductIds } }
        }) : [],
        variantIds.length > 0 ? tx.inventarioVariantes.findMany({
          where: { IdTienda: idTiendaOrigen, id_variante: { in: variantIds } }
        }) : [],
        variantIds.length > 0 ? tx.productoVariantes.findMany({
          where: { id_variante: { in: variantIds } },
          select: { id_variante: true, id_producto: true, precio_venta: true, precio_tecnico: true, precio_compra: true }
        }) : [],
        knijicoIds.length > 0 ? tx.inventario_Knijico.findMany({
          where: { IdTienda: idTiendaDestino, id_pantalla: { in: knijicoIds } }
        }) : [],
        allProductIds.length > 0 ? tx.inventarioTiendas.findMany({
          where: { IdTienda: idTiendaDestino, id_producto: { in: allProductIds } }
        }) : [],
        variantIds.length > 0 ? tx.inventarioVariantes.findMany({
          where: { IdTienda: idTiendaDestino, id_variante: { in: variantIds } }
        }) : []
      ]);

      // Validar existencia y stock suficiente en ORIGEN dentro de la transacción antes de cualquier modificación
      for (const [idPantalla, data] of knijicoMap.entries()) {
        const inv = invOrigenKnijico.find(i => i.id_pantalla === idPantalla);
        if (!inv || inv.stock < data.cantidad) {
          throw new Error(
            `Stock insuficiente en sucursal de origen para la pantalla ${data.item.nombre || ('ID ' + idPantalla)}. Stock actual: ${inv?.stock ?? 0}, a trasladar: ${data.cantidad}`
          );
        }
      }

      for (const [, data] of estandarMap.entries()) {
        if (data.idVariante) {
          const inv = invOrigenVariantes.find(iv => iv.id_variante === data.idVariante);
          if (!inv || inv.stock < data.cantidad) {
            throw new Error(
              `Stock insuficiente en sucursal de origen para la variante ${data.item.nombre || ('ID ' + data.idVariante)}. Stock actual: ${inv?.stock ?? 0}, a trasladar: ${data.cantidad}`
            );
          }
        } else {
          const inv = invOrigenEstandar.find(i => i.id_producto === data.idProducto);
          if (!inv || inv.stock < data.cantidad) {
            throw new Error(
              `Stock insuficiente en sucursal de origen para el producto ${data.item.nombre || ('ID ' + data.idProducto)}. Stock actual: ${inv?.stock ?? 0}, a trasladar: ${data.cantidad}`
            );
          }
        }
      }

      const nuevoTraslado = await tx.traslados.create({
        data: {
          IdTiendaOrigen: idTiendaOrigen,
          IdTiendaDestino: idTiendaDestino,
          IdUsuarioEmisor: validUserId,
          estado: "Completado",
          nota: nota || null,
          Detalles: {
            create: items.map(item => ({
              id_producto: item.tipo === 'estandar' ? item.id_producto : null,
              id_variante: item.tipo === 'estandar' && item.id_variante ? item.id_variante : null,
              id_pantalla: item.tipo === 'knijico' ? item.id_pantalla : null,
              cantidad: item.cantidad
            }))
          }
        }
      });

      const fechaMov = new Date();
      const kardexBatch: any[] = [];

      // Procesar Knijico
      for (const [idPantalla, data] of knijicoMap.entries()) {
        const invOrig = invOrigenKnijico.find(i => i.id_pantalla === idPantalla)!;
        const stockOrigenNuevo = invOrig.stock - data.cantidad;

        await tx.inventario_Knijico.update({
          where: { id_inventario: invOrig.id_inventario },
          data: { stock: stockOrigenNuevo }
        });

        kardexBatch.push({
          IdTienda: idTiendaOrigen,
          id_pantalla: idPantalla,
          id_usuario: validUserId,
          fecha_movimiento: fechaMov,
          tipo_movimiento: "SALIDA_TRASLADO",
          cantidad: data.cantidad,
          stock_restante_despues: stockOrigenNuevo,
          referencia: `Traslado #${nuevoTraslado.IdTraslado} a Tienda ID ${idTiendaDestino}`
        });

        const invDest = invDestinoKnijico.find(i => i.id_pantalla === idPantalla);
        let stockDestinoNuevo = data.cantidad;
        if (invDest) {
          stockDestinoNuevo = invDest.stock + data.cantidad;
          await tx.inventario_Knijico.update({
            where: { id_inventario: invDest.id_inventario },
            data: { stock: stockDestinoNuevo }
          });
        } else {
          await tx.inventario_Knijico.create({
            data: {
              IdTienda: idTiendaDestino,
              id_pantalla: idPantalla,
              stock: data.cantidad,
              numero_caja: 1
            }
          });
        }

        kardexBatch.push({
          IdTienda: idTiendaDestino,
          id_pantalla: idPantalla,
          id_usuario: validUserId,
          fecha_movimiento: fechaMov,
          tipo_movimiento: "ENTRADA_TRASLADO",
          cantidad: data.cantidad,
          stock_restante_despues: stockDestinoNuevo,
          referencia: `Traslado #${nuevoTraslado.IdTraslado} desde Tienda ID ${idTiendaOrigen}`
        });
      }

      // Procesar Estándar (Base y Variantes)
      const invDestEstandarMap = new Map(invDestinoEstandar.map(i => [i.id_producto, i]));
      for (const [, data] of estandarMap.entries()) {
        if (data.idVariante) {
          const invOrig = invOrigenVariantes.find(iv => iv.id_variante === data.idVariante)!;
          const stockOrigenNuevo = invOrig.stock - data.cantidad;

          await tx.inventarioVariantes.update({
            where: { id_inventario_variante: invOrig.id_inventario_variante },
            data: { stock: stockOrigenNuevo }
          });

          kardexBatch.push({
            IdTienda: idTiendaOrigen,
            id_producto: data.idProducto,
            id_variante: data.idVariante,
            id_usuario: validUserId,
            fecha_movimiento: fechaMov,
            tipo_movimiento: "SALIDA_TRASLADO",
            cantidad: data.cantidad,
            stock_restante_despues: stockOrigenNuevo,
            referencia: `Traslado #${nuevoTraslado.IdTraslado} a Tienda ID ${idTiendaDestino}`
          });

          const invDest = invDestinoVariantes.find(iv => iv.id_variante === data.idVariante);
          let stockDestinoNuevo = data.cantidad;
          if (invDest) {
            stockDestinoNuevo = invDest.stock + data.cantidad;
            await tx.inventarioVariantes.update({
              where: { id_inventario_variante: invDest.id_inventario_variante },
              data: { stock: stockDestinoNuevo }
            });
          } else {
            const vDet = variantDetails.find(vd => vd.id_variante === data.idVariante);
            await tx.inventarioVariantes.create({
              data: {
                IdTienda: idTiendaDestino,
                id_variante: data.idVariante,
                stock: data.cantidad,
                precio_venta: vDet?.precio_venta || 0,
                precio_compra: vDet?.precio_compra || 0,
                precio_tecnico: vDet?.precio_tecnico || 0
              }
            });
          }

          const parentDest = invDestEstandarMap.get(data.idProducto);
          if (!parentDest) {
            const createdParent = await tx.inventarioTiendas.create({
              data: {
                IdTienda: idTiendaDestino,
                id_producto: data.idProducto,
                stock: 0,
                stock_minimo: 5,
                eliminado: false
              }
            });
            invDestEstandarMap.set(data.idProducto, createdParent);
          } else if (parentDest.eliminado) {
            await tx.inventarioTiendas.update({
              where: { IdInventario: parentDest.IdInventario },
              data: { eliminado: false }
            });
            parentDest.eliminado = false;
          }

          kardexBatch.push({
            IdTienda: idTiendaDestino,
            id_producto: data.idProducto,
            id_variante: data.idVariante,
            id_usuario: validUserId,
            fecha_movimiento: fechaMov,
            tipo_movimiento: "ENTRADA_TRASLADO",
            cantidad: data.cantidad,
            stock_restante_despues: stockDestinoNuevo,
            referencia: `Traslado #${nuevoTraslado.IdTraslado} desde Tienda ID ${idTiendaOrigen}`
          });
        } else {
          const invOrig = invOrigenEstandar.find(i => i.id_producto === data.idProducto)!;
          const stockOrigenNuevo = invOrig.stock - data.cantidad;

          await tx.inventarioTiendas.update({
            where: { IdInventario: invOrig.IdInventario },
            data: { stock: stockOrigenNuevo }
          });

          kardexBatch.push({
            IdTienda: idTiendaOrigen,
            id_producto: data.idProducto,
            id_usuario: validUserId,
            fecha_movimiento: fechaMov,
            tipo_movimiento: "SALIDA_TRASLADO",
            cantidad: data.cantidad,
            stock_restante_despues: stockOrigenNuevo,
            referencia: `Traslado #${nuevoTraslado.IdTraslado} a Tienda ID ${idTiendaDestino}`
          });

          const invDest = invDestEstandarMap.get(data.idProducto);
          let stockDestinoNuevo = data.cantidad;
          if (invDest) {
            stockDestinoNuevo = invDest.stock + data.cantidad;
            await tx.inventarioTiendas.update({
              where: { IdInventario: invDest.IdInventario },
              data: {
                stock: stockDestinoNuevo,
                eliminado: false
              }
            });
            invDest.stock = stockDestinoNuevo;
            invDest.eliminado = false;
          } else {
            const createdDest = await tx.inventarioTiendas.create({
              data: {
                IdTienda: idTiendaDestino,
                id_producto: data.idProducto,
                stock: data.cantidad,
                stock_minimo: 5,
                eliminado: false
              }
            });
            invDestEstandarMap.set(data.idProducto, createdDest);
          }

          kardexBatch.push({
            IdTienda: idTiendaDestino,
            id_producto: data.idProducto,
            id_usuario: validUserId,
            fecha_movimiento: fechaMov,
            tipo_movimiento: "ENTRADA_TRASLADO",
            cantidad: data.cantidad,
            stock_restante_despues: stockDestinoNuevo,
            referencia: `Traslado #${nuevoTraslado.IdTraslado} desde Tienda ID ${idTiendaOrigen}`
          });
        }
      }

      if (kardexBatch.length > 0) {
        for (let i = 0; i < kardexBatch.length; i += 50) {
          await tx.kardex.createMany({ data: kardexBatch.slice(i, i + 50) });
        }
      }

      const tiendaOrigen = await tx.tiendas.findUnique({
        where: { IdTienda: idTiendaOrigen },
        select: { Nombre: true }
      });

      return {
        nuevoTraslado,
        tiendaOrigenNombre: tiendaOrigen?.Nombre || "Sucursal de Origen"
      };
    }, {
      maxWait: 10000,
      timeout: 30000
    });

    return {
      success: true,
      trasladoId: traslado.nuevoTraslado.IdTraslado,
      tiendaOrigenNombre: traslado.tiendaOrigenNombre,
      usuarioNombre: sessionUser.usuario
    };

  } catch (error: any) {
    console.error("Error procesando traslado:", error);
    return { success: false, error: error.message || "Error al procesar el traslado." };
  }
}

// --- SOLICITUDES DE TRASLADO ---

export async function crearSolicitudTraslado(
  idTiendaSolicita: number, // Tienda Destino
  idTiendaProvee: number, // Tienda Origen
  idUsuarioSolicita: number,
  cantidad: number,
  idProducto?: number,
  idPantalla?: number,
  idVariante?: number
) {
  try {
    const sessionUser = await requireSessionUser();
    if (!sessionUser) {
      return { success: false, error: "Sesión expirada o no autorizada. Inicie sesión nuevamente." };
    }

    const destId = Number(idTiendaSolicita);
    const provId = Number(idTiendaProvee);
    const qtyNum = Number(cantidad);

    if (!Number.isInteger(destId) || destId <= 0 || !Number.isInteger(provId) || provId <= 0 || destId === provId) {
      return { success: false, error: "La sucursal solicitante y la proveedora deben ser válidas y diferentes." };
    }
    if (!Number.isInteger(qtyNum) || qtyNum < 1) {
      return { success: false, error: "La cantidad solicitada debe ser un número entero mayor o igual a 1." };
    }
    if (!idProducto && !idPantalla) {
      return { success: false, error: "Debe especificar un producto o pantalla para solicitar." };
    }

    const solicitud = await prisma.traslados.create({
      data: {
        IdTiendaOrigen: provId,
        IdTiendaDestino: destId,
        IdUsuarioEmisor: sessionUser.id_usuario, // Usuario que pide
        estado: "Pendiente",
        nota: idPantalla ? "Solicitud Knijico desde Disponibilidad Global" : "Solicitud desde Disponibilidad Global",
        Detalles: {
          create: [{
            id_producto: idProducto || null,
            id_variante: idVariante || null,
            id_pantalla: idPantalla || null,
            cantidad: qtyNum
          }]
        }
      }
    });
    return { success: true, data: solicitud };
  } catch (error: any) {
    console.error("Error creando solicitud de traslado:", error);
    return { success: false, error: "Error al crear la solicitud." };
  }
}

export async function getSolicitudesEntrantes(idTienda: number) {
  try {
    const solicitudes = await prisma.traslados.findMany({
      where: {
        IdTiendaOrigen: idTienda,
        estado: "Pendiente"
      },
      include: {
        TiendaDestino: { select: { Nombre: true } },
        UsuarioEmisor: { select: { usuario: true } },
        Detalles: {
          include: {
            Producto: { select: { nombre_producto: true, codigo_barras: true, id_producto: true } },
            Variante: { select: { nombre_variante: true, codigo_barras: true, id_variante: true } },
            Pantalla_Knijico: {
              select: {
                modelo_equipo: true,
                codigo_barras: true,
                id_pantalla: true,
                Lote: { select: { nombre_lote: true } }
              }
            }
          }
        }
      },
      orderBy: { fecha_traslado: 'desc' }
    });

    // Enriquecer con ubicación física (InventarioTiendas -> Ubicaciones) y Lote/Caja (Inventario_Knijico) en tienda origen
    const productIds = Array.from(
      new Set(
        solicitudes.flatMap(sol =>
          sol.Detalles.filter(d => !d.id_pantalla && d.id_producto).map(d => d.id_producto!)
        )
      )
    );
    const variantIds = Array.from(
      new Set(
        solicitudes.flatMap(sol =>
          sol.Detalles.filter(d => !d.id_pantalla && d.id_variante).map(d => d.id_variante!)
        )
      )
    );
    const knijicoIds = Array.from(
      new Set(
        solicitudes.flatMap(sol =>
          sol.Detalles.filter(d => !!d.id_pantalla).map(d => d.id_pantalla!)
        )
      )
    );

    const [invTiendasOrigen, invVariantesOrigen, invKnijicoOrigen] = await Promise.all([
      productIds.length > 0
        ? prisma.inventarioTiendas.findMany({
            where: { IdTienda: idTienda, id_producto: { in: productIds } },
            select: {
              id_producto: true,
              stock: true,
              Ubicacion: { select: { nombre_ubicacion: true } }
            }
          })
        : [],
      variantIds.length > 0
        ? prisma.inventarioVariantes.findMany({
            where: { IdTienda: idTienda, id_variante: { in: variantIds } },
            select: { id_variante: true, stock: true }
          })
        : [],
      knijicoIds.length > 0
        ? prisma.inventario_Knijico.findMany({
            where: { IdTienda: idTienda, id_pantalla: { in: knijicoIds } },
            select: { id_pantalla: true, numero_caja: true, stock: true }
          })
        : []
    ]);

    const invTiendaMap = new Map(invTiendasOrigen.map(it => [it.id_producto, it]));
    const invVarianteMap = new Map(invVariantesOrigen.map(iv => [iv.id_variante, iv]));
    const invKnijicoMap = new Map(invKnijicoOrigen.map(ik => [ik.id_pantalla, ik]));

    // Formatear para el cliente
    const data = solicitudes
      .filter(sol => sol.Detalles.length > 0)
      .map(sol => ({
        IdTraslado: sol.IdTraslado,
        tiendaSolicitante: sol.TiendaDestino.Nombre,
        usuarioSolicita: sol.UsuarioEmisor.usuario,
        fecha: sol.fecha_traslado,
        detalles: sol.Detalles.map(d => {
          const isKnijico = !!d.id_pantalla;
          const invProd = d.id_producto ? invTiendaMap.get(d.id_producto) : undefined;
          const invVar = d.id_variante ? invVarianteMap.get(d.id_variante) : undefined;
          const invKni = d.id_pantalla ? invKnijicoMap.get(d.id_pantalla) : undefined;

          return {
            IdDetalle: d.IdDetalle,
            IdTraslado: sol.IdTraslado,
            id_producto: d.id_producto || d.id_pantalla,
            id_pantalla: d.id_pantalla || null,
            id_variante: d.id_variante || null,
            isKnijico,
            nombre: isKnijico
              ? d.Pantalla_Knijico?.modelo_equipo
              : (d.Variante ? `${d.Producto?.nombre_producto} - ${d.Variante.nombre_variante}` : d.Producto?.nombre_producto),
            codigo_barras: isKnijico
              ? d.Pantalla_Knijico?.codigo_barras
              : (d.Variante ? (d.Variante.codigo_barras || `VAR${d.Variante.id_variante}`) : d.Producto?.codigo_barras),
            cantidad: d.cantidad,
            modelo_equipo: d.Pantalla_Knijico?.modelo_equipo,
            ubicacion: !isKnijico ? (invProd?.Ubicacion?.nombre_ubicacion || "Sin ubicación") : null,
            lote: isKnijico ? (d.Pantalla_Knijico?.Lote?.nombre_lote || "Sin lote") : null,
            numero_caja: isKnijico ? (invKni?.numero_caja ?? 1) : null,
            stock_origen: isKnijico
              ? (invKni?.stock ?? 0)
              : (d.id_variante ? (invVar?.stock ?? 0) : (invProd?.stock ?? 0))
          };
        })
      }));

    return { success: true, data };
  } catch (error: any) {
    console.error("Error obteniendo solicitudes entrantes:", error);
    return { success: false, error: "Error al cargar las solicitudes." };
  }
}

export async function actualizarCantidadDetalleSolicitud(
  idDetalle: number,
  nuevaCantidad: number
): Promise<{ success: boolean; idDetalle?: number; cantidad?: number; error?: string }> {
  try {
    const sessionUser = await requireSessionUser();
    if (!sessionUser) {
      return { success: false, error: "Sesión expirada o no autorizada. Inicie sesión nuevamente." };
    }

    const detalleIdNum = Number(idDetalle);
    const qtyNum = Number(nuevaCantidad);

    if (!Number.isInteger(detalleIdNum) || detalleIdNum <= 0) {
      return { success: false, error: "Identificador de detalle inválido." };
    }
    if (!Number.isInteger(qtyNum) || qtyNum < 1) {
      return { success: false, error: "La cantidad debe ser un número entero mayor o igual a 1." };
    }

    return await prisma.$transaction(async (tx) => {
      const detalle = await tx.traslados_Detalle.findUnique({
        where: { IdDetalle: detalleIdNum },
        include: {
          Traslado: { select: { IdTraslado: true, estado: true, IdTiendaOrigen: true } }
        }
      });

      if (!detalle || !detalle.Traslado) {
        throw new Error("El ítem de la solicitud no existe o ya fue eliminado.");
      }
      if (detalle.Traslado.estado !== "Pendiente") {
        throw new Error(
          `No se puede modificar la cantidad porque la solicitud #${detalle.IdTraslado} se encuentra en estado "${detalle.Traslado.estado || "Desconocido"}".`
        );
      }

      if (qtyNum > detalle.cantidad) {
        let stockOrigenReal = 0;
        const idTiendaOrigen = detalle.Traslado.IdTiendaOrigen;

        if (detalle.id_pantalla) {
          const invKni = await tx.inventario_Knijico.findFirst({
            where: { IdTienda: idTiendaOrigen, id_pantalla: detalle.id_pantalla },
            select: { stock: true }
          });
          stockOrigenReal = Number(invKni?.stock ?? 0);
        } else if (detalle.id_variante) {
          const invVar = await tx.inventarioVariantes.findFirst({
            where: { IdTienda: idTiendaOrigen, id_variante: detalle.id_variante },
            select: { stock: true }
          });
          stockOrigenReal = Number(invVar?.stock ?? 0);
        } else if (detalle.id_producto) {
          const invProd = await tx.inventarioTiendas.findFirst({
            where: { IdTienda: idTiendaOrigen, id_producto: detalle.id_producto },
            select: { stock: true }
          });
          stockOrigenReal = Number(invProd?.stock ?? 0);
        }

        if (qtyNum > stockOrigenReal) {
          throw new Error(`No puede superar el stock disponible en la sucursal origen (${stockOrigenReal}).`);
        }
      }

      await tx.traslados_Detalle.update({
        where: { IdDetalle: detalleIdNum },
        data: { cantidad: qtyNum }
      });

      return { success: true, idDetalle: detalleIdNum, cantidad: qtyNum };
    }, {
      maxWait: 10000,
      timeout: 30000
    });
  } catch (error: any) {
    console.error("Error actualizando cantidad de detalle de solicitud:", error);
    return { success: false, error: error?.message || "No se pudo actualizar la cantidad del ítem." };
  }
}

export async function eliminarDetalleSolicitud(
  idDetalle: number
): Promise<{ success: boolean; idDetalle?: number; idTraslado?: number; solicitudCancelada?: boolean; error?: string }> {
  try {
    const sessionUser = await requireSessionUser();
    if (!sessionUser) {
      return { success: false, error: "Sesión expirada o no autorizada. Inicie sesión nuevamente." };
    }

    const detalleIdNum = Number(idDetalle);
    if (!Number.isInteger(detalleIdNum) || detalleIdNum <= 0) {
      return { success: false, error: "Identificador de detalle inválido." };
    }

    return await prisma.$transaction(async (tx) => {
      const detalle = await tx.traslados_Detalle.findUnique({
        where: { IdDetalle: detalleIdNum },
        include: {
          Traslado: { select: { IdTraslado: true, estado: true } }
        }
      });

      if (!detalle) {
        throw new Error("El ítem de la solicitud no existe o ya fue eliminado.");
      }
      if (detalle.Traslado?.estado !== "Pendiente") {
        throw new Error(
          `No se puede eliminar el ítem porque la solicitud #${detalle.IdTraslado} se encuentra en estado "${detalle.Traslado?.estado || "Desconocido"}".`
        );
      }

      await tx.traslados_Detalle.delete({
        where: { IdDetalle: detalleIdNum }
      });

      const restantes = await tx.traslados_Detalle.count({
        where: { IdTraslado: detalle.IdTraslado }
      });

      const solicitudCancelada = restantes === 0;
      if (solicitudCancelada) {
        await tx.traslados.update({
          where: { IdTraslado: detalle.IdTraslado },
          data: { estado: "Cancelado" }
        });
      }

      return {
        success: true,
        idDetalle: detalleIdNum,
        idTraslado: detalle.IdTraslado,
        solicitudCancelada
      };
    }, {
      maxWait: 10000,
      timeout: 30000
    });
  } catch (error: any) {
    console.error("Error eliminando detalle de solicitud:", error);
    return { success: false, error: error?.message || "No se pudo eliminar el ítem de la solicitud." };
  }
}

export async function cancelarSolicitud(idTraslado: number) {
  try {
    const sessionUser = await requireSessionUser();
    if (!sessionUser) {
      return { success: false, error: "Sesión expirada o no autorizada. Inicie sesión nuevamente." };
    }

    const idNum = Number(idTraslado);
    if (!Number.isInteger(idNum) || idNum <= 0) {
      return { success: false, error: "Identificador de solicitud inválido." };
    }

    const result = await prisma.traslados.updateMany({
      where: { IdTraslado: idNum, estado: "Pendiente" },
      data: { estado: "Cancelado" }
    });

    if (result.count === 0) {
      const existing = await prisma.traslados.findUnique({
        where: { IdTraslado: idNum },
        select: { estado: true }
      });
      if (!existing) {
        return { success: false, error: "La solicitud no existe." };
      }
      return {
        success: false,
        error: `No se puede cancelar la solicitud #${idNum} porque ya se encuentra en estado "${existing.estado}".`
      };
    }

    return { success: true };
  } catch (error: any) {
    console.error("Error cancelando solicitud:", error);
    return { success: false, error: "Error al cancelar." };
  }
}

export async function completarTrasladoSolicitud(
  idsTraslados: number[],
  idUsuarioConfirma: number,
  otpCode: string,
  hash: string,
  timestamp: number
) {
  try {
    const otpError = validarOtpTraslado(otpCode, hash, timestamp);
    if (otpError) {
      return { success: false, error: otpError };
    }

    // 1. Validar usuario confirmador estrictamente desde la sesión activa
    const sessionUser = await requireSessionUser();
    if (!sessionUser) {
      return { success: false, error: "Sesión expirada o no autorizada. Inicie sesión nuevamente." };
    }
    const validUserId = sessionUser.id_usuario;

    const uniqueIds = Array.from(
      new Set((idsTraslados || []).map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0))
    );
    if (uniqueIds.length === 0) {
      return { success: false, error: "No se proporcionaron solicitudes válidas para despachar." };
    }

    // 2. Reclamar estado Pendiente -> Completado al inicio para bloquear doble despacho concurrente
    const txResult = await prisma.$transaction(async (tx) => {
      const claimResult = await tx.traslados.updateMany({
        where: { IdTraslado: { in: uniqueIds }, estado: "Pendiente" },
        data: {
          estado: "Completado",
          IdUsuarioEmisor: validUserId
        }
      });

      if (claimResult.count !== uniqueIds.length) {
        throw new Error("Una o más solicitudes no son válidas o ya fueron procesadas.");
      }

      const traslados = await tx.traslados.findMany({
        where: { IdTraslado: { in: uniqueIds } },
        include: { Detalles: true }
      });

      if (!traslados || traslados.length !== uniqueIds.length) {
        throw new Error("Una o más solicitudes no existen.");
      }

      // Agrupar y consolidar los items para validar stock por tienda origen
      const knijicoReq = new Map<string, { idTiendaOrigen: number; idTiendaDestino: number; idPantalla: number; cantidad: number }>();
      const estandarReq = new Map<string, { idTiendaOrigen: number; idTiendaDestino: number; idProducto: number; idVariante?: number; cantidad: number }>();

      for (const traslado of traslados) {
        for (const item of traslado.Detalles) {
          if (item.id_pantalla) {
            const key = `${traslado.IdTiendaOrigen}_${item.id_pantalla}`;
            const existing = knijicoReq.get(key);
            if (existing) {
              existing.cantidad += item.cantidad;
            } else {
              knijicoReq.set(key, {
                idTiendaOrigen: traslado.IdTiendaOrigen,
                idTiendaDestino: traslado.IdTiendaDestino,
                idPantalla: item.id_pantalla,
                cantidad: item.cantidad
              });
            }
          } else if (item.id_producto) {
            const key = item.id_variante
              ? `${traslado.IdTiendaOrigen}_v_${item.id_variante}`
              : `${traslado.IdTiendaOrigen}_${item.id_producto}`;
            const existing = estandarReq.get(key);
            if (existing) {
              existing.cantidad += item.cantidad;
            } else {
              estandarReq.set(key, {
                idTiendaOrigen: traslado.IdTiendaOrigen,
                idTiendaDestino: traslado.IdTiendaDestino,
                idProducto: item.id_producto,
                idVariante: item.id_variante || undefined,
                cantidad: item.cantidad
              });
            }
          }
        }
      }

      // Batch query origen & destino DENTRO de la transacción
      const allKnijicoPantallas = Array.from(new Set(Array.from(knijicoReq.values()).map(r => r.idPantalla)));
      const allEstandarProductos = Array.from(new Set(Array.from(estandarReq.values()).map(r => r.idProducto)));
      const allVariantIds = Array.from(new Set(
        Array.from(estandarReq.values()).filter(r => !!r.idVariante).map(r => r.idVariante!)
      ));
      const allTiendas = Array.from(new Set([
        ...traslados.map(t => t.IdTiendaOrigen),
        ...traslados.map(t => t.IdTiendaDestino)
      ]));

      const [allInvKnijico, allInvEstandar, allInvVariantes, variantDetails] = await Promise.all([
        allKnijicoPantallas.length > 0 ? tx.inventario_Knijico.findMany({
          where: {
            IdTienda: { in: allTiendas },
            id_pantalla: { in: allKnijicoPantallas }
          }
        }) : [],
        allEstandarProductos.length > 0 ? tx.inventarioTiendas.findMany({
          where: {
            IdTienda: { in: allTiendas },
            id_producto: { in: allEstandarProductos }
          }
        }) : [],
        allVariantIds.length > 0 ? tx.inventarioVariantes.findMany({
          where: {
            IdTienda: { in: allTiendas },
            id_variante: { in: allVariantIds }
          }
        }) : [],
        allVariantIds.length > 0 ? tx.productoVariantes.findMany({
          where: { id_variante: { in: allVariantIds } },
          select: { id_variante: true, id_producto: true, precio_venta: true, precio_tecnico: true, precio_compra: true }
        }) : []
      ]);

      // Validar stocks en origen dentro de la transacción antes de modificar nada
      for (const req of knijicoReq.values()) {
        const invOrig = allInvKnijico.find(i => i.IdTienda === req.idTiendaOrigen && i.id_pantalla === req.idPantalla);
        if (!invOrig || invOrig.stock < req.cantidad) {
          throw new Error(
            `Stock insuficiente en sucursal de origen para la pantalla ID ${req.idPantalla}. Stock actual: ${invOrig?.stock ?? 0}, a trasladar: ${req.cantidad}`
          );
        }
      }

      for (const req of estandarReq.values()) {
        if (req.idVariante) {
          const invOrig = allInvVariantes.find(i => i.IdTienda === req.idTiendaOrigen && i.id_variante === req.idVariante);
          if (!invOrig || invOrig.stock < req.cantidad) {
            throw new Error(
              `Stock insuficiente en sucursal de origen para la variante ID ${req.idVariante}. Stock actual: ${invOrig?.stock ?? 0}, a trasladar: ${req.cantidad}`
            );
          }
        } else {
          const invOrig = allInvEstandar.find(i => i.IdTienda === req.idTiendaOrigen && i.id_producto === req.idProducto);
          if (!invOrig || invOrig.stock < req.cantidad) {
            throw new Error(
              `Stock insuficiente en sucursal de origen para el producto ID ${req.idProducto}. Stock actual: ${invOrig?.stock ?? 0}, a trasladar: ${req.cantidad}`
            );
          }
        }
      }

      const fechaTraslado = new Date();
      const kardexBatch: any[] = [];

      const currentKnijicoStocks = new Map<string, { id_inventario?: number; stock: number }>();
      for (const inv of allInvKnijico) {
        currentKnijicoStocks.set(`${inv.IdTienda}_${inv.id_pantalla}`, { id_inventario: inv.id_inventario, stock: inv.stock });
      }

      const currentEstandarStocks = new Map<string, { IdInventario?: number; stock: number; eliminado: boolean }>();
      for (const inv of allInvEstandar) {
        currentEstandarStocks.set(`${inv.IdTienda}_${inv.id_producto}`, {
          IdInventario: inv.IdInventario,
          stock: inv.stock,
          eliminado: Boolean(inv.eliminado)
        });
      }

      const currentVarianteStocks = new Map<string, { id_inventario_variante?: number; stock: number }>();
      for (const inv of allInvVariantes) {
        currentVarianteStocks.set(`${inv.IdTienda}_${inv.id_variante}`, {
          id_inventario_variante: inv.id_inventario_variante,
          stock: inv.stock
        });
      }

      for (const traslado of traslados) {
        for (const item of traslado.Detalles) {
          if (item.id_pantalla) {
            const origKey = `${traslado.IdTiendaOrigen}_${item.id_pantalla}`;
            const destKey = `${traslado.IdTiendaDestino}_${item.id_pantalla}`;

            const origEntry = currentKnijicoStocks.get(origKey)!;
            origEntry.stock -= item.cantidad;

            await tx.inventario_Knijico.update({
              where: { id_inventario: origEntry.id_inventario! },
              data: { stock: origEntry.stock }
            });

            kardexBatch.push({
              IdTienda: traslado.IdTiendaOrigen,
              id_pantalla: item.id_pantalla,
              id_usuario: validUserId,
              tipo_movimiento: "SALIDA_TRASLADO",
              cantidad: item.cantidad,
              stock_restante_despues: origEntry.stock,
              fecha_movimiento: fechaTraslado,
              referencia: `Traslado #${traslado.IdTraslado} a Tienda ID ${traslado.IdTiendaDestino} (Solicitud)`
            });

            const destEntry = currentKnijicoStocks.get(destKey);
            let stockDestinoNuevo = item.cantidad;
            if (destEntry && destEntry.id_inventario) {
              destEntry.stock += item.cantidad;
              stockDestinoNuevo = destEntry.stock;
              await tx.inventario_Knijico.update({
                where: { id_inventario: destEntry.id_inventario },
                data: { stock: destEntry.stock }
              });
            } else {
              const createdDestK = await tx.inventario_Knijico.create({
                data: {
                  IdTienda: traslado.IdTiendaDestino,
                  id_pantalla: item.id_pantalla,
                  stock: item.cantidad,
                  numero_caja: 1
                }
              });
              currentKnijicoStocks.set(destKey, { id_inventario: createdDestK.id_inventario, stock: item.cantidad });
            }

            kardexBatch.push({
              IdTienda: traslado.IdTiendaDestino,
              id_pantalla: item.id_pantalla,
              id_usuario: validUserId,
              tipo_movimiento: "ENTRADA_TRASLADO",
              cantidad: item.cantidad,
              stock_restante_despues: stockDestinoNuevo,
              fecha_movimiento: fechaTraslado,
              referencia: `Traslado #${traslado.IdTraslado} desde Tienda ID ${traslado.IdTiendaOrigen} (Solicitud)`
            });
          } else if (item.id_producto) {
            if (item.id_variante) {
              const origKey = `${traslado.IdTiendaOrigen}_${item.id_variante}`;
              const destKey = `${traslado.IdTiendaDestino}_${item.id_variante}`;

              const origEntry = currentVarianteStocks.get(origKey)!;
              origEntry.stock -= item.cantidad;

              await tx.inventarioVariantes.update({
                where: { id_inventario_variante: origEntry.id_inventario_variante! },
                data: { stock: origEntry.stock }
              });

              kardexBatch.push({
                IdTienda: traslado.IdTiendaOrigen,
                id_producto: item.id_producto,
                id_variante: item.id_variante,
                id_usuario: validUserId,
                tipo_movimiento: "SALIDA_TRASLADO",
                cantidad: item.cantidad,
                stock_restante_despues: origEntry.stock,
                fecha_movimiento: fechaTraslado,
                referencia: `Traslado #${traslado.IdTraslado} a Tienda ID ${traslado.IdTiendaDestino} (Solicitud)`
              });

              const destEntry = currentVarianteStocks.get(destKey);
              let stockDestinoNuevo = item.cantidad;
              if (destEntry && destEntry.id_inventario_variante) {
                destEntry.stock += item.cantidad;
                stockDestinoNuevo = destEntry.stock;
                await tx.inventarioVariantes.update({
                  where: { id_inventario_variante: destEntry.id_inventario_variante },
                  data: { stock: destEntry.stock }
                });
              } else {
                const vDet = variantDetails.find(vd => vd.id_variante === item.id_variante);
                const createdDestVar = await tx.inventarioVariantes.create({
                  data: {
                    IdTienda: traslado.IdTiendaDestino,
                    id_variante: item.id_variante,
                    stock: item.cantidad,
                    precio_venta: vDet?.precio_venta || 0,
                    precio_compra: vDet?.precio_compra || 0,
                    precio_tecnico: vDet?.precio_tecnico || 0
                  }
                });
                currentVarianteStocks.set(destKey, {
                  id_inventario_variante: createdDestVar.id_inventario_variante,
                  stock: item.cantidad
                });
              }

              // Asegurar que el padre exista y esté visible (eliminado: false) en destino
              const parentKey = `${traslado.IdTiendaDestino}_${item.id_producto}`;
              const parentEntry = currentEstandarStocks.get(parentKey);
              if (!parentEntry) {
                const createdParent = await tx.inventarioTiendas.create({
                  data: {
                    IdTienda: traslado.IdTiendaDestino,
                    id_producto: item.id_producto,
                    stock: 0,
                    stock_minimo: 5,
                    eliminado: false
                  }
                });
                currentEstandarStocks.set(parentKey, {
                  IdInventario: createdParent.IdInventario,
                  stock: 0,
                  eliminado: false
                });
              } else if (parentEntry.IdInventario && parentEntry.eliminado) {
                await tx.inventarioTiendas.update({
                  where: { IdInventario: parentEntry.IdInventario },
                  data: { eliminado: false }
                });
                parentEntry.eliminado = false;
              }

              kardexBatch.push({
                IdTienda: traslado.IdTiendaDestino,
                id_producto: item.id_producto,
                id_variante: item.id_variante,
                id_usuario: validUserId,
                tipo_movimiento: "ENTRADA_TRASLADO",
                cantidad: item.cantidad,
                stock_restante_despues: stockDestinoNuevo,
                fecha_movimiento: fechaTraslado,
                referencia: `Traslado #${traslado.IdTraslado} desde Tienda ID ${traslado.IdTiendaOrigen} (Solicitud)`
              });
            } else {
              const origKey = `${traslado.IdTiendaOrigen}_${item.id_producto}`;
              const destKey = `${traslado.IdTiendaDestino}_${item.id_producto}`;

              const origEntry = currentEstandarStocks.get(origKey)!;
              origEntry.stock -= item.cantidad;

              await tx.inventarioTiendas.update({
                where: { IdInventario: origEntry.IdInventario! },
                data: { stock: origEntry.stock }
              });

              kardexBatch.push({
                IdTienda: traslado.IdTiendaOrigen,
                id_producto: item.id_producto,
                id_usuario: validUserId,
                tipo_movimiento: "SALIDA_TRASLADO",
                cantidad: item.cantidad,
                stock_restante_despues: origEntry.stock,
                fecha_movimiento: fechaTraslado,
                referencia: `Traslado #${traslado.IdTraslado} a Tienda ID ${traslado.IdTiendaDestino} (Solicitud)`
              });

              const destEntry = currentEstandarStocks.get(destKey);
              let stockDestinoNuevo = item.cantidad;
              if (destEntry && destEntry.IdInventario) {
                destEntry.stock += item.cantidad;
                destEntry.eliminado = false;
                stockDestinoNuevo = destEntry.stock;
                await tx.inventarioTiendas.update({
                  where: { IdInventario: destEntry.IdInventario },
                  data: {
                    stock: destEntry.stock,
                    eliminado: false
                  }
                });
              } else {
                const createdDestStd = await tx.inventarioTiendas.create({
                  data: {
                    IdTienda: traslado.IdTiendaDestino,
                    id_producto: item.id_producto,
                    stock: item.cantidad,
                    stock_minimo: 5,
                    eliminado: false
                  }
                });
                currentEstandarStocks.set(destKey, {
                  IdInventario: createdDestStd.IdInventario,
                  stock: item.cantidad,
                  eliminado: false
                });
              }

              kardexBatch.push({
                IdTienda: traslado.IdTiendaDestino,
                id_producto: item.id_producto,
                id_usuario: validUserId,
                tipo_movimiento: "ENTRADA_TRASLADO",
                cantidad: item.cantidad,
                stock_restante_despues: stockDestinoNuevo,
                fecha_movimiento: fechaTraslado,
                referencia: `Traslado #${traslado.IdTraslado} desde Tienda ID ${traslado.IdTiendaOrigen} (Solicitud)`
              });
            }
          }
        }
      }

      if (kardexBatch.length > 0) {
        for (let i = 0; i < kardexBatch.length; i += 50) {
          await tx.kardex.createMany({ data: kardexBatch.slice(i, i + 50) });
        }
      }

      const originStoreId = traslados[0]?.IdTiendaOrigen;
      const tiendaOrigen = originStoreId
        ? await tx.tiendas.findUnique({ where: { IdTienda: originStoreId }, select: { Nombre: true } })
        : null;

      return {
        tiendaOrigenNombre: tiendaOrigen?.Nombre || "Sucursal de Origen"
      };
    }, {
      maxWait: 10000,
      timeout: 30000
    });

    return {
      success: true,
      tiendaOrigenNombre: txResult.tiendaOrigenNombre,
      usuarioNombre: sessionUser.usuario
    };
  } catch (error: any) {
    console.error("Error completando solicitud de traslado:", error);
    return { success: false, error: error.message || "Error al completar el traslado." };
  }
}

export async function searchGlobalKnijicoStock(modelo_equipo: string) {
  try {
    const rawQuery = modelo_equipo.trim();
    const isKnijico13_0 = /^000\d{10}$/.test(rawQuery);
    const isKnijico13_7 = /^7\d{12}$/.test(rawQuery);
    const idExtraido = isKnijico13_0 || isKnijico13_7 ? parseInt(rawQuery, 10) : undefined;
    const wordWith7 = isKnijico13_0 ? '7' + rawQuery.substring(1) : (isKnijico13_7 ? rawQuery : undefined);

    const inventarios = await prisma.inventario_Knijico.findMany({
      where: {
        stock: { gt: 0 },
        Pantalla: {
          OR: [
            { modelo_equipo: { contains: rawQuery } },
            ...(wordWith7 ? [{ codigo_barras: wordWith7 }] : []),
            ...(idExtraido ? [{ id_pantalla: idExtraido }] : []),
            { codigo_barras: { equals: rawQuery } }
          ],
          AND: [{ OR: [{ eliminado: false }, { eliminado: null }] }]
        }
      },
      include: {
        Tienda: { select: { Nombre: true, IdTienda: true } },
        Pantalla: { 
          select: { 
            id_pantalla: true, 
            modelo_equipo: true,
            Lote: { select: { nombre_lote: true } }
          } 
        }
      }
    });

    const data = inventarios.map(inv => ({
      tiendaId: inv.IdTienda,
      tienda: `${inv.Tienda.Nombre} (Lote: ${inv.Pantalla.Lote?.nombre_lote || 'Global'} - Caja: ${inv.numero_caja})`,
      stock: inv.stock,
      id_pantalla_sample: inv.id_pantalla,
      isKnijico: true,
      modelo_equipo: inv.Pantalla.modelo_equipo
    }));

    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: "Error consultando stock global." };
  }
}
