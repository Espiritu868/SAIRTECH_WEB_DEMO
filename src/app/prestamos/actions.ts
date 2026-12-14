"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { isCajaExpirada } from "@/lib/timezone";

async function resolvePrestamoUserId(explicitUserId?: number): Promise<number> {
  const session: any = await getSession();
  const sessionUserId = Number(session?.userId || session?.id_usuario || session?.id || 0);
  if (sessionUserId > 0) return sessionUserId;
  if (explicitUserId && Number(explicitUserId) > 0) return Number(explicitUserId);
  throw new Error("No se detectó un usuario en la sesión activa. Por favor, inicie sesión nuevamente.");
}

export async function getPrestamos(storeId: number) {
  try {
    const prestamos = await prisma.prestamos.findMany({
      where: { IdTienda: storeId },
      include: {
        Cliente: true,
        UsuarioDeudor: true,
        UsuarioRegistra: true,
        Abonos: {
          include: {
            UsuarioRegistra: true
          },
          orderBy: { fecha: 'desc' }
        },
        Venta: {
          include: {
            Detalles_Venta: {
              select: { descripcion: true, cantidad: true }
            }
          }
        }
      },
      orderBy: { fecha_creacion: 'desc' }
    });
    const store = await prisma.tiendas.findUnique({
      where: { IdTienda: storeId }
    });
    
    return { success: true, data: prestamos, store };
  } catch (error) {
    console.error("Error obteniendo prestamos:", error);
    return { success: false, error: "Error al cargar préstamos" };
  }
}

export async function registrarAbono(prestamoId: number, monto: number, nota: string, usuarioId: number, storeId: number, ingresarACaja: boolean = true, metodoPago: string = "Efectivo") {
  try {
    const effectiveUserId = await resolvePrestamoUserId(usuarioId);
    const prestamo = await prisma.prestamos.findUnique({
      where: { id_prestamo: prestamoId },
      include: { Cliente: true, UsuarioDeudor: true }
    });

    if (!prestamo) return { success: false, error: "Préstamo no encontrado" };
    if (prestamo.estado === "Pagado") return { success: false, error: "Este préstamo ya está pagado" };
    if (monto <= 0) return { success: false, error: "El monto debe ser mayor a 0" };
    
    const saldoActual = Number(prestamo.saldo_pendiente);
    if (monto > saldoActual) {
      return { success: false, error: `El monto no puede superar el saldo pendiente de ${saldoActual}` };
    }

    if (ingresarACaja) {
      const cajaActiva = await prisma.cajas.findFirst({
        where: { IdTienda: storeId, estado: "Abierta" }
      });
      if (!cajaActiva) {
        return { success: false, error: "No hay una caja abierta para registrar este abono." };
      }
      if (isCajaExpirada(cajaActiva.fecha_apertura)) {
        return { success: false, error: "Caja Expirada. La caja actual pertenece a un día anterior o superó las 24 horas. Realice el cierre de caja antes de registrar abonos hoy." };
      }
    }

    const nuevoSaldo = saldoActual - monto;
    const nuevoEstado = nuevoSaldo <= 0 ? "Pagado" : "Pendiente";
    const fechaPagado = nuevoEstado === "Pagado" ? new Date() : null;

    await prisma.$transaction(async (tx) => {
      // 1. Crear el abono
      await tx.abonos_Prestamo.create({
        data: {
          id_prestamo: prestamoId,
          monto: monto,
          nota: nota || null,
          id_usuario_registra: effectiveUserId
        }
      });

      // 2. Actualizar el saldo y estado del préstamo
      await tx.prestamos.update({
        where: { id_prestamo: prestamoId },
        data: {
          saldo_pendiente: nuevoSaldo,
          estado: nuevoEstado,
          ...(fechaPagado ? { fecha_pagado: fechaPagado } : {})
        }
      });

      // 3. Inyectar el abono a la caja de ser solicitado
      if (ingresarACaja) {
        const cajaActiva = await tx.cajas.findFirst({
          where: { IdTienda: storeId, estado: 'Abierta' }
        });

        if (cajaActiva) {
          const deudorNombre = prestamo.id_cliente 
            ? `${prestamo.Cliente?.nombre} ${prestamo.Cliente?.apellido}`
            : `@${prestamo.UsuarioDeudor?.usuario}`;

          await tx.movimientos_Caja.create({
            data: {
              id_caja: cajaActiva.id_caja,
              id_usuario: effectiveUserId,
              tipo: "INGRESO",
              monto: monto,
              concepto: `Abono a Préstamo #${prestamoId} de ${deudorNombre} (${prestamo.concepto}) - ${metodoPago}`,
            }
          });
        }
      }
    });

    revalidatePath("/prestamos");
    revalidatePath("/caja");
    return { success: true };
  } catch (error) {
    console.error("Error registrando abono:", error);
    return { success: false, error: "Error interno al procesar abono" };
  }
}


export async function crearPrestamoManual(data: {
  storeId: number;
  idUsuarioRegistra: number;
  type: 'cliente' | 'usuario';
  idDeudor: number;
  monto: number;
  concepto: string;
  passwordFirma: string;
}) {
  try {
    if (data.monto <= 0) return { success: false, error: "El monto debe ser mayor a 0" };
    if (!data.concepto) return { success: false, error: "El concepto es requerido" };
    if (!data.idDeudor) return { success: false, error: "Debe seleccionar un cliente o usuario deudor" };

    // 1. Verificar Firma
    const bcrypt = require('bcryptjs');
    const todosLosUsuarios = await prisma.usuarios.findMany({
      where: { password_hash: { not: '' } }
    });
    
    let usuarioFirmante = null;
    for (const u of todosLosUsuarios) {
      if (u.password_hash && bcrypt.compareSync(data.passwordFirma, u.password_hash)) {
        usuarioFirmante = u;
        break;
      }
    }

    if (!usuarioFirmante) {
      return { success: false, error: "Contraseña de autorización incorrecta" };
    }
    
    // 2. Verificar Caja Abierta del día
    const cajaActiva = await prisma.cajas.findFirst({
      where: { IdTienda: data.storeId, estado: "Abierta" }
    });
    if (!cajaActiva) {
      return { success: false, error: "No hay una caja abierta para registrar este vale/préstamo." };
    }
    if (isCajaExpirada(cajaActiva.fecha_apertura)) {
      return { success: false, error: "Caja Expirada. Realice el cierre de caja pendiente." };
    }

    // 3. Crear Préstamo
    const nuevoPrestamo = await prisma.prestamos.create({
      data: {
        IdTienda: data.storeId,
        id_usuario_deudor: data.type === 'usuario' ? data.idDeudor : null,
        id_cliente: data.type === 'cliente' ? data.idDeudor : null,
        concepto: data.concepto,
        total: data.monto,
        saldo_pendiente: data.monto,
        estado: "Pendiente",
        id_usuario_registra: usuarioFirmante.id_usuario
      }
    });

    return { success: true, data: nuevoPrestamo };
  } catch (error: any) {
    console.error("Error creando préstamo manual:", error);
    return { success: false, error: error.message || "Error interno" };
  }
}

export async function getPersonasParaPrestamo() {
  try {
    const clientes = await prisma.clientes.findMany({ where: { estado: "Activo" } });
    const usuarios = await prisma.usuarios.findMany({ where: { estado: "Activo" } });
    return { success: true, data: { clientes, usuarios } };
  } catch (error) {
    return { success: false, error: "Error cargando personas" };
  }
}

export async function registrarAbonoGlobal(storeId: number, tipoDeudor: 'cliente' | 'usuario', idDeudor: number, montoTotalPago: number, nota: string, usuarioId: number, metodoPago: string = "Efectivo") {
  try {
    const effectiveUserId = await resolvePrestamoUserId(usuarioId);
    if (montoTotalPago <= 0) return { success: false, error: "El monto debe ser mayor a 0" };

    const cajaActiva = await prisma.cajas.findFirst({
      where: { IdTienda: storeId, estado: "Abierta" }
    });
    if (!cajaActiva) {
      return { success: false, error: "No hay una caja abierta para registrar este pago global." };
    }
    if (isCajaExpirada(cajaActiva.fecha_apertura)) {
      return { success: false, error: "Caja Expirada. Realice el cierre de caja pendiente." };
    }

    // Obtener prestamos pendientes
    const prestamosPendientes = await prisma.prestamos.findMany({
      where: {
        IdTienda: storeId,
        estado: 'Pendiente',
        ...(tipoDeudor === 'cliente' ? { id_cliente: idDeudor } : { id_usuario_deudor: idDeudor })
      },
      orderBy: { fecha_creacion: 'asc' },
      include: { Cliente: true, UsuarioDeudor: true }
    });

    if (prestamosPendientes.length === 0) {
      return { success: false, error: "El deudor seleccionado no tiene deudas pendientes." };
    }

    const deudaTotal = prestamosPendientes.reduce((sum, p) => sum + Number(p.saldo_pendiente), 0);
    if (montoTotalPago > deudaTotal) {
      return { success: false, error: `El monto supera la deuda total acumulada de ${deudaTotal}` };
    }

    let montoRestante = montoTotalPago;
    
    await prisma.$transaction(async (tx) => {
      // 1. Inyectar total a caja inmediatamente
      const deudorNombre = prestamosPendientes[0].id_cliente 
        ? `${prestamosPendientes[0].Cliente?.nombre} ${prestamosPendientes[0].Cliente?.apellido}`
        : `@${prestamosPendientes[0].UsuarioDeudor?.usuario}`;

      await tx.movimientos_Caja.create({
        data: {
          id_caja: cajaActiva.id_caja,
          id_usuario: effectiveUserId,
          tipo: "INGRESO",
          monto: montoTotalPago,
          concepto: `Liquidación Global de Cuentas x Cobrar de ${deudorNombre} - ${metodoPago}`,
        }
      });

      // 2. Distribuir el pago entre los prestamos más antiguos
      for (const p of prestamosPendientes) {
        if (montoRestante <= 0) break;

        const saldoP = Number(p.saldo_pendiente);
        const montoAbonarAEstaCuenta = Math.min(saldoP, montoRestante);
        
        montoRestante -= montoAbonarAEstaCuenta;
        const nuevoSaldo = saldoP - montoAbonarAEstaCuenta;
        const nuevoEstado = nuevoSaldo <= 0 ? "Pagado" : "Pendiente";
        const fechaPagado = nuevoEstado === "Pagado" ? new Date() : null;

        // Crear abono
        await tx.abonos_Prestamo.create({
          data: {
            id_prestamo: p.id_prestamo,
            monto: montoAbonarAEstaCuenta,
            nota: `(Pago Global) ${nota}`.trim(),
            id_usuario_registra: effectiveUserId
          }
        });

        // Actualizar prestamo
        await tx.prestamos.update({
          where: { id_prestamo: p.id_prestamo },
          data: {
            saldo_pendiente: nuevoSaldo,
            estado: nuevoEstado,
            ...(fechaPagado ? { fecha_pagado: fechaPagado } : {})
          }
        });
      }
    });

    revalidatePath("/prestamos");
    revalidatePath("/caja");
    return { success: true };
  } catch (error) {
    console.error("Error registrando abono global:", error);
    return { success: false, error: "Error interno al procesar abono global" };
  }
}
export async function eliminarPrestamo(idPrestamo: number) {
  try {
    const effectiveUserId = await resolvePrestamoUserId();

    await prisma.$transaction(async (tx) => {
      const prestamo = await tx.prestamos.findUnique({
        where: { id_prestamo: idPrestamo }
      });
      if (!prestamo) {
        throw new Error("Préstamo no encontrado.");
      }

      // Buscar ingresos en cajas abiertas asociados a abonos de este préstamo para revertir su impacto
      const movimientosAbono = await tx.movimientos_Caja.findMany({
        where: {
          tipo: "INGRESO",
          concepto: { startsWith: `Abono a Préstamo #${idPrestamo} ` },
          Caja: {
            IdTienda: prestamo.IdTienda,
            estado: "Abierta"
          }
        }
      });

      for (const mov of movimientosAbono) {
        let sufijoMetodo = "Efectivo";
        if (mov.concepto.endsWith(" - Transferencia")) sufijoMetodo = "Transferencia";
        else if (mov.concepto.endsWith(" - Tarjeta")) sufijoMetodo = "Tarjeta";

        if (Number(mov.monto) > 0.009) {
          await tx.movimientos_Caja.create({
            data: {
              id_caja: mov.id_caja,
              id_usuario: effectiveUserId,
              tipo: "EGRESO",
              monto: mov.monto,
              concepto: `Reversión por Eliminación de Préstamo #${idPrestamo} - ${sufijoMetodo}`.slice(0, 255)
            }
          });
        }
      }

      await tx.abonos_Prestamo.deleteMany({ where: { id_prestamo: idPrestamo } });
      await tx.prestamos.delete({ where: { id_prestamo: idPrestamo } });
    });

    revalidatePath("/prestamos");
    revalidatePath("/caja");
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
} 
 export async function actualizarClientePrestamo(idPrestamo: number, type: 'cliente' | 'usuario', idDeudor: number) { try { await prisma.prestamos.update({ where: { id_prestamo: idPrestamo }, data: { id_cliente: type === 'cliente' ? idDeudor : null, id_usuario_deudor: type === 'usuario' ? idDeudor : null } }); return { success: true }; } catch(e:any) { return { success: false, error: e.message }; } }
