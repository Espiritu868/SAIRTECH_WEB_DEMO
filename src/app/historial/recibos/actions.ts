"use server";

import { prisma } from '@/lib/prisma';
import { enviarOTPAnulacion } from '@/lib/mailer';
import { saveOTP, verifyOTP } from '@/lib/otpStore';
import bcrypt from 'bcryptjs';
import { getSession } from '@/lib/auth';
import { getCorreosDestino, getCorreosDestinoDetalle } from '@/lib/notificaciones';

export async function getHistorialRecibos(storeId: number, term: string = '') {
  try {
    let whereClause: any = {
      IdTienda: storeId
    };

    const searchWords = term.trim().split(' ').filter(w => w.length > 0);
    if (searchWords.length > 0) {
      whereClause.AND = searchWords.map(word => ({
        OR: [
          { id_venta: isNaN(Number(term)) ? undefined : Number(term) },
          { Cliente: { nombre: { contains: word } } },
          { Cliente: { apellido: { contains: word } } },
          { Cliente: { numero_identidad: { contains: word } } }
        ].filter(cond => Object.values(cond)[0] !== undefined)
      }));
    }

    const [ventas, tiendaData] = await Promise.all([
      prisma.ventas.findMany({
        where: whereClause,
        take: searchWords.length > 0 ? 50 : 100,
        select: {
          id_venta: true,
          fecha_venta: true,
          total: true,
          metodo_pago: true,
          estado: true,
          motivo_anulacion: true,
          id_caja: true,
          Usuario: {
            select: { usuario: true }
          },
          Caja: {
            select: { estado: true }
          },
          Cliente: {
            select: {
              id_cliente: true,
              nombre: true,
              apellido: true,
              numero_identidad: true,
              telefono: true
            }
          },
          Detalles_Venta: {
            select: {
              id_detalle: true,
              descripcion: true,
              cantidad: true,
              precio_unitario: true,
              subtotal: true,
              Producto: {
                select: {
                  nombre_producto: true
                }
              }
            }
          },
          Orden: {
            select: {
              id_orden: true,
              problema_reportado: true,
              trabajo_realizado: true,
              estado: true,
              Equipo: {
                select: {
                  modelo: true,
                  imei_serie: true,
                  Marca: { select: { nombre_marca: true } },
                  Cliente: {
                    select: {
                      id_cliente: true,
                      nombre: true,
                      apellido: true,
                      numero_identidad: true,
                      telefono: true
                    }
                  }
                }
              }
            }
          }
        },
        orderBy: { id_venta: 'desc' }
      }),
      prisma.tiendas.findUnique({
        where: { IdTienda: storeId }
      })
    ]);

    const mixedVentas = ventas.filter((v: any) => v.metodo_pago === 'Mixto');
    const mixedVentaIds = mixedVentas.map((v: any) => v.id_venta);
    const mixedCajaIds = Array.from(new Set(mixedVentas.map((v: any) => v.id_caja).filter(Boolean))) as number[];
    const mixedMovementsMap = new Map<number, { efectivo: number; tarjeta: number; transferencia: number }>();

    if (mixedVentaIds.length > 0) {
      const movimientos = await prisma.movimientos_Caja.findMany({
        where: {
          Caja: { IdTienda: storeId },
          ...(mixedCajaIds.length > 0 ? { id_caja: { in: mixedCajaIds } } : {}),
          OR: mixedVentaIds.map((id: number) => ({
            concepto: { startsWith: `Venta POS #${id} - ` }
          }))
        },
        select: { concepto: true, monto: true }
      });

      for (const m of movimientos) {
        const match = m.concepto.match(/Venta POS #(\d+) - (Efectivo|Tarjeta|Transferencia)/i);
        if (match) {
          const id = parseInt(match[1], 10);
          const metodo = match[2].toLowerCase();
          if (!mixedMovementsMap.has(id)) {
            mixedMovementsMap.set(id, { efectivo: 0, tarjeta: 0, transferencia: 0 });
          }
          const entry = mixedMovementsMap.get(id)!;
          if (metodo === 'efectivo') entry.efectivo += Number(m.monto);
          else if (metodo === 'tarjeta') entry.tarjeta += Number(m.monto);
          else if (metodo === 'transferencia') entry.transferencia += Number(m.monto);
        }
      }
    }

    const data = ventas.map((v: any) => ({
      id_venta: v.id_venta,
      fecha_venta: v.fecha_venta,
      total: Number(v.total),
      metodo_pago: v.metodo_pago,
      pagos_mixtos: mixedMovementsMap.get(v.id_venta) || null,
      cajero: v.Usuario?.usuario || 'N/A',
      estado: v.estado,
      motivo_anulacion: v.motivo_anulacion,
      id_caja: v.id_caja,
      caja_estado: v.Caja?.estado || null,
      cliente: v.Cliente ? {
        id_cliente: v.Cliente.id_cliente,
        nombre_completo: `${v.Cliente.nombre} ${v.Cliente.apellido}`.trim(),
        identidad: v.Cliente.numero_identidad,
        telefono: v.Cliente.telefono
      } : (v.Orden?.Equipo?.Cliente ? {
        id_cliente: v.Orden.Equipo.Cliente.id_cliente,
        nombre_completo: `${v.Orden.Equipo.Cliente.nombre} ${v.Orden.Equipo.Cliente.apellido}`.trim(),
        identidad: v.Orden.Equipo.Cliente.numero_identidad,
        telefono: v.Orden.Equipo.Cliente.telefono
      } : { nombre_completo: 'Consumidor Final' }),
      detalles: v.Detalles_Venta.map((d: any) => ({
        id_detalle: d.id_detalle,
        descripcion: d.descripcion || d.Producto?.nombre_producto || 'Artículo',
        cantidad: d.cantidad,
        precio_unitario: Number(d.precio_unitario),
        subtotal: Number(d.subtotal)
      })),
      orden_relacionada: v.Orden ? {
        id_orden: v.Orden.id_orden,
        equipo: `${v.Orden.Equipo?.Marca?.nombre_marca || ''} ${v.Orden.Equipo?.modelo || ''}`.trim(),
        imei_serie: v.Orden.Equipo?.imei_serie || 'N/A',
        problema: v.Orden.problema_reportado,
        trabajo_realizado: v.Orden.trabajo_realizado || ''
      } : null
    }));

    return { success: true, data, tienda: tiendaData };

  } catch (error) {
    console.error("Error obteniendo historial de recibos:", error);
    return { success: false, error: "Error al cargar el historial de recibos" };
  }
}

export async function getCorreosParaOTP() {
  try {
    const data = await getCorreosDestinoDetalle('otp');
    return { success: true, data };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function solicitarOTPAnulacion(email: string, idVenta: number, sessionId: string) {
  try {
    const emailNorm = email.trim().toLowerCase();
    const correosValidos = await getCorreosDestino('otp');
    if (!correosValidos.includes(emailNorm)) {
      return { success: false, error: "El correo seleccionado no está autorizado para recibir códigos OTP." };
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    saveOTP(sessionId, emailNorm, otpCode);
    const sent = await enviarOTPAnulacion(emailNorm, otpCode, idVenta);
    if (!sent) {
      return { success: false, error: "No se pudo enviar el correo con el OTP" };
    }
    return { success: true };
  } catch (error) {
    console.error("Error en solicitarOTPAnulacion:", error);
    return { success: false, error: "Error interno del servidor" };
  }
}

export async function anularVenta(
  idVenta: number,
  motivo: string,
  otpCode: string,
  sessionId: string,
  accionOrden: 'entregado' | 'recibido' | 'ninguna'
) {
  try {
    // 1. Verify OTP
    const isValid = verifyOTP(sessionId, otpCode);
    if (!isValid) {
      return { success: false, error: "Código OTP inválido o expirado" };
    }

    // Obtener el usuario activo de la sesión que está anulando la venta
    const session = await getSession();
    const fechaAnulacion = new Date();

    // 2. Anular la Venta en una Transacción
    await prisma.$transaction(async (tx) => {
      // A. Obtener venta con detalles y orden
      const venta = await tx.ventas.findUnique({
        where: { id_venta: idVenta },
        include: {
          Detalles_Venta: true,
          Caja: true
        }
      });

      if (!venta) throw new Error("Venta no encontrada");
      if (venta.estado === 'Anulada') throw new Error("La venta ya está anulada");

      const sessionAny = session as any;
      const usuarioAnulaId = sessionAny?.userId ? Number(sessionAny.userId) : (sessionAny?.id_usuario ? Number(sessionAny.id_usuario) : venta.id_usuario);

      // B. Marcar Venta como Anulada
      await tx.ventas.update({
        where: { id_venta: idVenta },
        data: {
          estado: 'Anulada',
          motivo_anulacion: motivo,
          fecha_anulacion: fechaAnulacion,
          id_usuario_anula: usuarioAnulaId
        }
      });

      // C. Reversión Contable y Devolución Física en Movimientos de Caja (o Anulación de Crédito)
      const esVentaCredito = ['credito', 'crédito'].includes((venta.metodo_pago || '').trim().toLowerCase());

      if (esVentaCredito) {
        // Si la venta fue al crédito, NO insertar EGRESO en Movimientos_Caja.
        // Anular el registro correspondiente en Prestamos para no dejar una deuda fantasma.
        await tx.prestamos.updateMany({
          where: { id_venta: idVenta },
          data: {
            estado: 'Anulado',
            saldo_pendiente: 0,
            concepto: `Venta al crédito #${idVenta} [ANULADA: ${motivo}]`.slice(0, 255)
          }
        });
      } else if (venta.id_caja) {
        // Buscar todos los ingresos registrados originalmente para esta venta (Efectivo, Tarjeta, Transferencia o Mixto)
        const movimientosIngreso = await tx.movimientos_Caja.findMany({
          where: {
            id_caja: venta.id_caja,
            tipo: 'INGRESO',
            concepto: { startsWith: `Venta POS #${idVenta}` }
          }
        });

        if (movimientosIngreso.length > 0) {
          for (const mov of movimientosIngreso) {
            let metodo = '';
            if (mov.concepto.includes(' - ')) {
              metodo = mov.concepto.split(' - ')[1].trim();
            }
            const conceptoEgreso = metodo
              ? `Anulación de Venta #${idVenta} - ${metodo}. Motivo: ${motivo}`
              : `Anulación de Venta #${idVenta}. Motivo: ${motivo}`;

            if (Number(mov.monto) > 0.009) {
              await tx.movimientos_Caja.create({
                data: {
                  id_caja: venta.id_caja,
                  id_usuario: usuarioAnulaId,
                  monto: mov.monto,
                  tipo: 'EGRESO',
                  concepto: conceptoEgreso.slice(0, 255)
                }
              });
            }
          }
        } else if (Number(venta.total) > 0.009) {
          // Fallback para ventas sin desglose previo registrado
          await tx.movimientos_Caja.create({
            data: {
              id_caja: venta.id_caja,
              id_usuario: usuarioAnulaId,
              monto: venta.total,
              tipo: 'EGRESO',
              concepto: `Anulación de Venta #${idVenta} - ${venta.metodo_pago || 'General'}. Motivo: ${motivo}`.slice(0, 255)
            }
          });
        }
      }

      // D. Revertir inventario (si eran productos que restaron stock)
      for (const det of venta.Detalles_Venta) {
        // 1. Si era una pantalla Knijico
        const idKnijico = (det as any).id_pantalla_knijico || (() => {
          const m = det.descripcion?.match(/\[IDP:(\d+)\]/i);
          return m ? parseInt(m[1], 10) : null;
        })();

        if (idKnijico) {
          const invKnijico = await tx.inventario_Knijico.findUnique({
            where: { IdTienda_id_pantalla: { IdTienda: venta.IdTienda, id_pantalla: idKnijico } }
          });
          const ultimoKardexKnijico = await tx.kardex.findFirst({
            where: { IdTienda: venta.IdTienda, id_pantalla: idKnijico },
            orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
          });
          const stockBaseKnijico = ultimoKardexKnijico ? ultimoKardexKnijico.stock_restante_despues : (invKnijico?.stock ?? 0);
          const nuevoStock = stockBaseKnijico + det.cantidad;

          if (invKnijico) {
            await tx.inventario_Knijico.update({
              where: { id_inventario: invKnijico.id_inventario },
              data: { stock: nuevoStock }
            });
          } else {
            await tx.inventario_Knijico.create({
              data: {
                IdTienda: venta.IdTienda,
                id_pantalla: idKnijico,
                stock: nuevoStock,
                numero_caja: 1
              }
            });
          }

          // Registrar Kardex para la pantalla Knijico
          await tx.kardex.create({
            data: {
              IdTienda: venta.IdTienda,
              id_pantalla: idKnijico,
              id_usuario: usuarioAnulaId,
              fecha_movimiento: fechaAnulacion,
              tipo_movimiento: "ENTRADA POR ANULACION",
              cantidad: det.cantidad,
              stock_restante_despues: nuevoStock,
              referencia: `Venta Anulada #${idVenta} (Pantalla Knijico)`
            }
          });
        } else if (det.id_variante) {
          // 2. Si era una variante
          const invVar = await tx.inventarioVariantes.findUnique({
            where: { id_variante_IdTienda: { id_variante: det.id_variante, IdTienda: venta.IdTienda } }
          });
          const stockBaseVar = invVar?.stock ?? 0;
          const nuevoStock = stockBaseVar + det.cantidad;

          if (invVar) {
            await tx.inventarioVariantes.update({
              where: { id_inventario_variante: invVar.id_inventario_variante },
              data: { stock: nuevoStock }
            });
          } else {
            const varRef = await tx.productoVariantes.findUnique({
              where: { id_variante: det.id_variante },
              select: { precio_compra: true, precio_venta: true, precio_tecnico: true }
            });
            await tx.inventarioVariantes.create({
              data: {
                IdTienda: venta.IdTienda,
                id_variante: det.id_variante,
                stock: nuevoStock,
                precio_compra: det.costo_unitario ?? varRef?.precio_compra ?? 0,
                precio_venta: det.precio_unitario ?? varRef?.precio_venta ?? 0,
                precio_tecnico: varRef?.precio_tecnico ?? 0
              }
            });
          }

          // Registrar Kardex para la variante
          await tx.kardex.create({
            data: {
              IdTienda: venta.IdTienda,
              id_producto: det.id_producto || null,
              id_variante: det.id_variante,
              id_usuario: usuarioAnulaId,
              fecha_movimiento: fechaAnulacion,
              tipo_movimiento: "ENTRADA POR ANULACION",
              cantidad: det.cantidad,
              stock_restante_despues: nuevoStock,
              referencia: `Venta Anulada #${idVenta} (Variante)`
            }
          });
        } else if (det.id_producto) {
          // 3. Si era producto estándar
          const prod = await tx.productos.findUnique({
            where: { id_producto: det.id_producto }
          });
          
          if (prod && !prod.es_servicio) {
            const inv = await tx.inventarioTiendas.findFirst({
              where: { IdTienda: venta.IdTienda, id_producto: prod.id_producto }
            });
            const ultimoKardexProd = await tx.kardex.findFirst({
              where: { IdTienda: venta.IdTienda, id_producto: prod.id_producto, id_variante: null },
              orderBy: [{ fecha_movimiento: 'desc' }, { id_kardex: 'desc' }]
            });
            const stockBaseProd = ultimoKardexProd ? ultimoKardexProd.stock_restante_despues : (inv?.stock ?? 0);
            const nuevoStock = stockBaseProd + det.cantidad;

            if (inv) {
              await tx.inventarioTiendas.update({
                where: { IdInventario: inv.IdInventario },
                data: { stock: nuevoStock }
              });
            } else {
              await tx.inventarioTiendas.create({
                data: {
                  IdTienda: venta.IdTienda,
                  id_producto: prod.id_producto,
                  stock: nuevoStock,
                  stock_minimo: 5,
                  precio_compra: prod.precio_compra,
                  precio_venta: prod.precio_venta
                }
              });
            }

            // Registrar Kardex para el producto
            await tx.kardex.create({
              data: {
                IdTienda: venta.IdTienda,
                id_producto: prod.id_producto,
                id_usuario: usuarioAnulaId,
                fecha_movimiento: fechaAnulacion,
                tipo_movimiento: "ENTRADA POR ANULACION",
                cantidad: det.cantidad,
                stock_restante_despues: nuevoStock,
                referencia: `Venta Anulada #${idVenta}`
              }
            });
          }
        }
      }

      // E. Si la venta estaba ligada a una orden de taller, gestionar estado
      if (venta.id_orden) {
        if (accionOrden === 'entregado') {
          await tx.ordenes_Reparacion.update({
            where: { id_orden: venta.id_orden },
            data: { estado: 'Entregado' }
          });
        } else if (accionOrden === 'recibido') {
          await tx.ordenes_Reparacion.update({
            where: { id_orden: venta.id_orden },
            data: { estado: 'Recibido' }
          });
        }
      }

      // F. Anular cualquier reclamo de garantía activo asociado a esta venta
      for (const det of venta.Detalles_Venta) {
        await tx.reclamos_Garantia.updateMany({
          where: { id_detalle_venta: det.id_detalle },
          data: { 
            estado: 'Anulado',
            resolucion: `Anulado automáticamente porque la Venta #${idVenta} fue anulada.`
          }
        });
      }
    });

    return { success: true };
  } catch (error: any) {
    console.error("Error en anularVenta:", error);
    return { success: false, error: error.message || "Error al anular la venta" };
  }
}

async function verificarFirma(passwordFirma: string) {
  if (!passwordFirma || !passwordFirma.trim()) {
    return { success: false, error: "Contraseña o PIN de firma requerida" };
  }
  const usuarios = await prisma.usuarios.findMany({ where: { estado: 'Activo' } });
  for (const u of usuarios) {
    if (u.password_hash && bcrypt.compareSync(passwordFirma, u.password_hash)) {
      return { success: true, id_usuario: u.id_usuario, usuario: u.usuario, rol: u.rol };
    }
  }
  return { success: false, error: "Contraseña incorrecta. Firma denegada." };
}

export async function cambiarMetodoPago(
  idVenta: number,
  nuevoMetodo: string,
  passwordFirma: string,
  referencia?: string
) {
  try {
    const metodosPermitidos = ['Efectivo', 'Transferencia', 'Tarjeta'];
    if (!metodosPermitidos.includes(nuevoMetodo)) {
      return { success: false, error: "Método de pago no válido. Solo se permite Efectivo, Transferencia o Tarjeta." };
    }

    const firma = await verificarFirma(passwordFirma);
    if (!firma.success || !firma.id_usuario) {
      return { success: false, error: firma.error || "Firma denegada." };
    }

    const venta = await prisma.ventas.findUnique({
      where: { id_venta: idVenta },
      include: {
        Caja: true,
        Usuario: true
      }
    });

    if (!venta) {
      return { success: false, error: "Venta no encontrada." };
    }

    if (venta.estado === 'Anulada') {
      return { success: false, error: "No se puede cambiar el método de pago de una factura anulada." };
    }

    const metodoActualNormalizado = (venta.metodo_pago || '').trim();
    if (metodoActualNormalizado === 'Credito' || metodoActualNormalizado === 'Crédito') {
      return { 
        success: false, 
        error: "Esta venta fue registrada al Crédito. No se puede convertir a contado desde esta opción." 
      };
    }

    if (metodoActualNormalizado.toLowerCase() === nuevoMetodo.toLowerCase()) {
      return { success: false, error: `La venta ya se encuentra registrada con el método "${nuevoMetodo}".` };
    }

    if (!venta.id_caja || !venta.Caja) {
      return { success: false, error: "La venta no tiene un turno de caja asignado." };
    }

    if (venta.Caja.estado === 'Cerrada') {
      return { 
        success: false, 
        error: "La caja del turno en que se realizó esta venta ya fue CERRADA. Por seguridad contable no se permite alterar ventas de turnos cerrados." 
      };
    }

    await prisma.$transaction(async (tx) => {
      // 1. Actualizar método de pago en Ventas
      await tx.ventas.update({
        where: { id_venta: idVenta },
        data: {
          metodo_pago: nuevoMetodo
        }
      });

      // 2. Consolidación Limpia en Movimientos_Caja
      // Eliminar cualquier movimiento anterior (sea uno o múltiples registros fragmentados de pagos mixtos)
      const conceptoBusqueda = `Venta POS #${idVenta}`;
      await tx.movimientos_Caja.deleteMany({
        where: {
          id_caja: venta.id_caja!,
          concepto: {
            contains: conceptoBusqueda
          }
        }
      });

      // Crear exactamente un solo registro consolidado por el total de la venta
      const refTexto = referencia && referencia.trim() ? ` (Ref: ${referencia.trim()})` : '';
      const nuevoConcepto = `Venta POS #${idVenta} - ${nuevoMetodo}${refTexto}`;

      if (Number(venta.total) > 0.009) {
        await tx.movimientos_Caja.create({
          data: {
            id_caja: venta.id_caja!,
            id_usuario: firma.id_usuario,
            tipo: 'INGRESO',
            monto: venta.total,
            concepto: nuevoConcepto.slice(0, 255)
          }
        });
      }

      // 3. Auditoría en Log_Errores
      await tx.log_Errores.create({
        data: {
          modulo: "Contabilidad / Ventas",
          mensaje_corto: `Corrección de Pago en Venta #${idVenta}`,
          detalle_tecnico: `Autorizado por: ${firma.usuario} (ID: ${firma.id_usuario}). Cambio de '${venta.metodo_pago}' a '${nuevoMetodo}'. Monto: L. ${Number(venta.total).toFixed(2)}. Caja ID: #${venta.id_caja}.${referencia ? ` Ref/Nota: ${referencia.trim()}` : ''}`
        }
      });
    });

    return { 
      success: true, 
      message: `Método de pago corregido exitosamente de "${venta.metodo_pago}" a "${nuevoMetodo}".` 
    };
  } catch (error: any) {
    console.error("Error en cambiarMetodoPago:", error);
    return { success: false, error: error.message || "Error al actualizar método de pago." };
  }
}

