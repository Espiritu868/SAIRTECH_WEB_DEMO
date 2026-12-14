"use server";

import { prisma } from "@/lib/prisma";
import { unstable_noStore as noStore } from "next/cache";
import { logError } from "@/lib/logger";
import { enviarReporteCierrePorCorreo } from "@/lib/mailer";
import bcrypt from 'bcryptjs';
import { getSession } from "@/lib/auth";
import { formatHN, getHNDayRange, isCajaExpirada } from "@/lib/timezone";

export async function getSessionUsuario() {
  try {
    noStore();
    const session: any = await getSession();
    if (!session || !session.userId) return { success: false, user: null };
    const user = await prisma.usuarios.findUnique({
      where: { id_usuario: Number(session.userId) },
      select: { id_usuario: true, usuario: true, rol: true, permisos: true }
    });
    if (!user) return { success: false, user: null };
    let permisos: Record<string, boolean> = {};
    try {
      permisos = JSON.parse(user.permisos || "{}");
    } catch (e) {}
    return {
      success: true,
      user: {
        id: user.id_usuario,
        usuario: user.usuario,
        rol: user.rol,
        permisos
      }
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function verificarPasswordCuadre(passwordOrPin: string) {
  try {
    if (!passwordOrPin) return { success: false, error: "Debe ingresar su contraseña o PIN" };
    const clean = passwordOrPin.trim();

    // 1. Verificar si coincide con un PIN indexado directo
    let user = await prisma.usuarios.findFirst({
      where: { pin: clean, estado: 'Activo' },
      select: { id_usuario: true, usuario: true, rol: true, permisos: true }
    });

    // 2. Si no es un PIN, verificar contra las contraseñas con bcrypt
    if (!user) {
      const usuarios = await prisma.usuarios.findMany({
        where: { estado: 'Activo', password_hash: { not: '' } },
        select: { id_usuario: true, usuario: true, rol: true, permisos: true, password_hash: true }
      });
      for (const u of usuarios) {
        if (u.password_hash && bcrypt.compareSync(clean, u.password_hash)) {
          user = {
            id_usuario: u.id_usuario,
            usuario: u.usuario,
            rol: u.rol,
            permisos: u.permisos
          };
          break;
        }
      }
    }

    if (!user) {
      return { success: false, error: "Contraseña o PIN incorrecto." };
    }

    let permisos: Record<string, boolean> = {};
    try {
      permisos = JSON.parse(user.permisos || "{}");
    } catch (e) {}

    // Validar autorización: Rol Administrador o permiso explícito
    const isAuthorized = user.rol === "Administrador" || permisos.ver_cuadre_caja || permisos.ver_caja_totales;
    if (!isAuthorized) {
      return { 
        success: false, 
        error: "Acceso denegado: El usuario autenticado no tiene permisos para ver los cuadres de caja." 
      };
    }

    return {
      success: true,
      usuario: user.usuario,
      rol: user.rol
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Error al verificar autorización" };
  }
}

export async function getCajaActiva(idTienda: number) {
  try {
    noStore();
    const caja = await prisma.cajas.findFirst({
      where: { IdTienda: idTienda, estado: "Abierta" },
      include: {
        UsuarioAbre: { select: { usuario: true } }
      }
    });

    if (!caja) return { success: true, data: null };

    // Calcular ventas asociadas a la caja
    const ventas = await prisma.ventas.findMany({
      where: { id_caja: caja.id_caja, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } },
      select: { id_venta: true, total: true, metodo_pago: true }
    });

    const mixedSaleIds = new Set(ventas.filter(v => v.metodo_pago === "Mixto").map(v => v.id_venta));
    const movimientos = await prisma.movimientos_Caja.findMany({ where: { id_caja: caja.id_caja } });

    const efectivoDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Efectivo"))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const otrosDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && (m.concepto.includes(" - Tarjeta") || m.concepto.includes(" - Transferencia")))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const abonosTransferenciaTarjeta = movimientos
      .filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && (m.concepto.endsWith(" - Transferencia") || m.concepto.endsWith(" - Tarjeta")))
      .reduce((sum, m) => sum + Number(m.monto), 0)
      - movimientos
        .filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && (m.concepto.endsWith(" - Transferencia") || m.concepto.endsWith(" - Tarjeta")))
        .reduce((sum, m) => sum + Number(m.monto), 0);

    // Calcular efectivo vs otros métodos
    const totalVentas = ventas.reduce((sum, v) => sum + Number(v.total), 0);
    const totalEfectivo = ventas.filter(v => v.metodo_pago === "Efectivo").reduce((sum, v) => sum + Number(v.total), 0) + efectivoDeMixtos;
    const totalTransferencias = ventas.filter(v => v.metodo_pago !== "Efectivo" && v.metodo_pago !== "Mixto" && v.metodo_pago !== "Crédito" && v.metodo_pago !== "Credito").reduce((sum, v) => sum + Number(v.total), 0) + otrosDeMixtos + Math.max(0, abonosTransferenciaTarjeta);
    const totalCredito = ventas.filter(v => v.metodo_pago === "Crédito" || v.metodo_pago === "Credito").reduce((sum, v) => sum + Number(v.total), 0);

    // Check si está expirada (regla unificada UTC-6 Honduras / > 24 horas)
    const isExpirada = isCajaExpirada(caja.fecha_apertura);

    return { 
      success: true, 
      data: {
        ...caja,
        monto_inicial: Number(caja.monto_inicial),
        ventas_totales: totalVentas,
        ventas_efectivo: totalEfectivo,
        ventas_transferencias: totalTransferencias,
        ventas_credito: totalCredito,
        cantidad_ventas: ventas.length,
        isExpirada
      } 
    };
  } catch (error: any) {
    await logError("Caja", "Error al obtener caja activa", error);
    return { success: false, error: error.message };
  }
}

// Función auxiliar para verificar la firma
async function verificarFirma(passwordFirma: string) {
  if (!passwordFirma) return { success: false, error: "Contraseña o PIN de firma requerido" };
  const cleanPin = passwordFirma.trim();

  // 1. Búsqueda instantánea directa por PIN (0ms)
  const user = await prisma.usuarios.findFirst({
    where: { pin: cleanPin, estado: 'Activo' }
  });
  if (user) {
    return { success: true, id_usuario: user.id_usuario, usuario: user.usuario };
  }

  // 2. Fallback de auto-migración
  const usuarios = await prisma.usuarios.findMany({ where: { estado: 'Activo', password_hash: { not: '' } } });
  for (const u of usuarios) {
    if (u.password_hash && bcrypt.compareSync(cleanPin, u.password_hash)) {
      prisma.usuarios.update({ where: { id_usuario: u.id_usuario }, data: { pin: cleanPin } }).catch(console.error);
      return { success: true, id_usuario: u.id_usuario, usuario: u.usuario };
    }
  }
  return { success: false, error: "PIN o contraseña incorrecta. Firma denegada." };
}

export async function abrirCaja(idTienda: number, passwordFirma: string, montoInicial: number) {
  try {
    const firma = await verificarFirma(passwordFirma);
    if (!firma.success || !firma.id_usuario) return { success: false, error: firma.error };

    if (montoInicial < 0) return { success: false, error: "El monto inicial no puede ser negativo" };

    const resultado = await prisma.$transaction(async (tx) => {
      const activa = await tx.cajas.findFirst({
        where: { IdTienda: idTienda, estado: "Abierta" }
      });
      
      if (activa) {
        throw new Error("Ya existe una caja abierta para esta tienda.");
      }

      const nuevaCaja = await tx.cajas.create({
        data: {
          IdTienda: idTienda,
          id_usuario_abre: firma.id_usuario,
          monto_inicial: montoInicial,
          estado: "Abierta"
        }
      });
      return nuevaCaja;
    });

    return { success: true, data: resultado };
  } catch (error: any) {
    await logError("Caja", "Error al abrir caja", error);
    return { success: false, error: error.message };
  }
}

export async function getMovimientos(idCaja: number) {
  try {
    const movimientos = await prisma.movimientos_Caja.findMany({
      where: { id_caja: idCaja },
      include: {
        Usuario: { select: { usuario: true } }
      },
      orderBy: { fecha: 'desc' }
    });
    return { success: true, data: movimientos };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function agregarMovimiento(idCaja: number, passwordFirma: string, tipo: string, concepto: string, monto: number) {
  try {
    const firma = await verificarFirma(passwordFirma);
    if (!firma.success || !firma.id_usuario) return { success: false, error: firma.error };

    if (monto <= 0) return { success: false, error: "El monto debe ser mayor a 0" };

    await prisma.$transaction(async (tx) => {
      const caja = await tx.cajas.findUnique({ where: { id_caja: idCaja } });
      if (!caja || caja.estado !== "Abierta") {
        throw new Error("No se pueden registrar movimientos en una caja que no está abierta.");
      }

      if (tipo === "EGRESO") {
        const ventas = await tx.ventas.findMany({ 
          where: { id_caja: idCaja, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } },
          select: { id_venta: true, total: true, metodo_pago: true }
        });
        const mixedSaleIds = new Set(ventas.filter(v => v.metodo_pago === "Mixto").map(v => v.id_venta));
        const totalEfectivoPuro = ventas.filter(v => v.metodo_pago === "Efectivo").reduce((sum, v) => sum + Number(v.total), 0);
        
        const movimientos = await tx.movimientos_Caja.findMany({ where: { id_caja: idCaja } });
        const efectivoDeMixtos = movimientos
          .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Efectivo"))
          .filter(m => {
            const match = m.concepto.match(/Venta POS #(\d+)/);
            return match ? mixedSaleIds.has(Number(match[1])) : false;
          })
          .reduce((sum, m) => sum + Number(m.monto), 0);

        const totalEfectivo = totalEfectivoPuro + efectivoDeMixtos;
        const totalIngresos = movimientos
          .filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta"))
          .reduce((sum, m) => sum + Number(m.monto), 0);
        const totalEgresos = movimientos
          .filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta"))
          .reduce((sum, m) => sum + Number(m.monto), 0);
        
        const disponible = Number(caja.monto_inicial) + totalEfectivo + totalIngresos - totalEgresos;
        if (monto > disponible) {
          throw new Error(`No hay suficiente efectivo disponible en caja. Disponible: L. ${disponible.toFixed(2)}`);
        }
      }

      await tx.movimientos_Caja.create({
        data: {
          id_caja: idCaja,
          id_usuario: firma.id_usuario,
          tipo,
          concepto: concepto.toUpperCase(),
          monto
        }
      });
    });

    return { success: true };
  } catch (error: any) {
    await logError("Caja", "Error al registrar movimiento", error);
    return { success: false, error: error.message };
  }
}

export async function getAlertasCaja(idTienda: number) {
  try {
    const { start: hoy } = getHNDayRange();

    // Órdenes Entregadas hoy sin venta
    const ordenesEntregadas = await prisma.ordenes_Reparacion.findMany({
      where: {
        IdTienda: idTienda,
        estado: "Entregado",
        fecha_entrega: { gte: hoy },
        Ventas: { none: {} }
      }
    });

    // Préstamos creados hoy con saldo pendiente
    const prestamos = await prisma.prestamos.findMany({
      where: {
        IdTienda: idTienda,
        estado: "Pendiente",
        fecha_creacion: { gte: hoy },
        saldo_pendiente: { gt: 0 }
      }
    });

    return { 
      success: true, 
      alertas: {
        ordenesSinCobrar: ordenesEntregadas.length,
        prestamosPendientes: prestamos.length
      } 
    };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function generarReporteCaja(idCaja: number) {
  try {
    noStore();
    const caja = await prisma.cajas.findUnique({ where: { id_caja: idCaja } });
    if (!caja) return { success: false, error: "Caja no encontrada" };

    const ventas = await prisma.ventas.findMany({ where: { id_caja: idCaja, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } } });
    const mixedSaleIds = new Set(ventas.filter(v => v.metodo_pago === "Mixto").map(v => v.id_venta));
    const movimientos = await prisma.movimientos_Caja.findMany({ where: { id_caja: idCaja } });

    const efectivoDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Efectivo"))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const otrosDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && (m.concepto.includes(" - Tarjeta") || m.concepto.includes(" - Transferencia")))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const abonosTransferenciaTarjeta = movimientos
      .filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && (m.concepto.endsWith(" - Transferencia") || m.concepto.endsWith(" - Tarjeta")))
      .reduce((sum, m) => sum + Number(m.monto), 0)
      - movimientos
        .filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && (m.concepto.endsWith(" - Transferencia") || m.concepto.endsWith(" - Tarjeta")))
        .reduce((sum, m) => sum + Number(m.monto), 0);

    const totalVentasEfectivo = ventas.filter(v => v.metodo_pago === "Efectivo").reduce((sum, v) => sum + Number(v.total), 0) + efectivoDeMixtos;
    const totalTransferencias = ventas.filter(v => v.metodo_pago !== "Efectivo" && v.metodo_pago !== "Mixto" && v.metodo_pago !== "Crédito" && v.metodo_pago !== "Credito").reduce((sum, v) => sum + Number(v.total), 0) + otrosDeMixtos + Math.max(0, abonosTransferenciaTarjeta);
    const totalCredito = ventas.filter(v => v.metodo_pago === "Crédito" || v.metodo_pago === "Credito").reduce((sum, v) => sum + Number(v.total), 0);

    const ingresosManuales = movimientos.filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta")).reduce((sum, m) => sum + Number(m.monto), 0);
    const egresosManuales = movimientos.filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta")).reduce((sum, m) => sum + Number(m.monto), 0);

    const montoCalculado = Number(caja.monto_inicial) + totalVentasEfectivo + ingresosManuales - egresosManuales;

    const usuarioAbreInfo = await prisma.usuarios.findUnique({ where: { id_usuario: caja.id_usuario_abre } });
    const usuarioCierraInfo = caja.id_usuario_cierra ? await prisma.usuarios.findUnique({ where: { id_usuario: caja.id_usuario_cierra } }) : null;

    let reporteWa = `*REPORTE DE CAJA #${idCaja}*\n`;
    reporteWa += `*Estado:* ${caja.estado}\n\n`;
    reporteWa += `*Apertura:* ${usuarioAbreInfo?.usuario} - ${formatHN(caja.fecha_apertura)}\n`;
    if (caja.fecha_cierre) {
      reporteWa += `*Cierre:* ${usuarioCierraInfo?.usuario} - ${formatHN(caja.fecha_cierre)}\n\n`;
    } else {
      reporteWa += `*Reporte Generado:* ${formatHN(new Date())}\n\n`;
    }
    
    reporteWa += `*Fondo Inicial:* L. ${Number(caja.monto_inicial).toFixed(2)}\n`;
    reporteWa += `*Ventas Efectivo:* L. ${totalVentasEfectivo.toFixed(2)}\n`;
    reporteWa += `*Ventas Transf.:* L. ${totalTransferencias.toFixed(2)}\n`;
    reporteWa += `*Ventas a Crédito:* L. ${totalCredito.toFixed(2)}\n`;
    if (ingresosManuales > 0) reporteWa += `*Ingresos Extras:* L. ${ingresosManuales.toFixed(2)}\n`;
    if (egresosManuales > 0) reporteWa += `*Egresos/Gastos:* L. ${egresosManuales.toFixed(2)}\n\n`;
    
    reporteWa += `*Total Teórico Efectivo:* L. ${montoCalculado.toFixed(2)}\n`;

    if (caja.estado === "Cerrada" && caja.monto_cierre_real !== null) {
      reporteWa += `*Efectivo Reportado:* L. ${Number(caja.monto_cierre_real).toFixed(2)}\n`;
      const dif = Number(caja.diferencia);
      if (dif === 0) reporteWa += `*ESTADO:* CAJA CUADRADA PERFECTAMENTE\n`;
      else if (dif > 0) reporteWa += `*ESTADO:* SOBRANTE DE L. ${Math.abs(dif).toFixed(2)}\n`;
      else reporteWa += `*ESTADO:* FALTANTE DE L. ${Math.abs(dif).toFixed(2)}\n`;
    }

    // Configuración y Tienda para el Ticket
    const config = await prisma.configuracion_Empresa.findFirst();
    const tienda = await prisma.tiendas.findUnique({ where: { IdTienda: caja.IdTienda } });

    return { 
      success: true, 
      reporteText: reporteWa,
      configData: config,
      tiendaData: tienda,
      usuarioAbre: usuarioAbreInfo?.usuario || 'Sistema'
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function cerrarCaja(idCaja: number, passwordFirma: string, montoReal: number, fondoFlotante?: number, denominacionesStr?: string) {
  try {
    const firma = await verificarFirma(passwordFirma);
    if (!firma.success || !firma.id_usuario) return { success: false, error: firma.error };

    if (montoReal < 0) return { success: false, error: "El monto real no puede ser negativo" };

    const cierreResult = await prisma.$transaction(async (tx) => {
      const caja = await tx.cajas.findUnique({ where: { id_caja: idCaja } });
      if (!caja || caja.estado !== "Abierta") {
        throw new Error("La caja ya no está abierta o ya fue cerrada previamente.");
      }

      // 1. Obtener ventas asociadas a la caja
      const ventas = await tx.ventas.findMany({
        where: { id_caja: idCaja, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } }
      });
      const mixedSaleIds = new Set(ventas.filter(v => v.metodo_pago === "Mixto").map(v => v.id_venta));
      const movimientos = await tx.movimientos_Caja.findMany({ where: { id_caja: idCaja } });

      const efectivoDeMixtos = movimientos
        .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Efectivo"))
        .filter(m => {
          const match = m.concepto.match(/Venta POS #(\d+)/);
          return match ? mixedSaleIds.has(Number(match[1])) : false;
        })
        .reduce((sum, m) => sum + Number(m.monto), 0);

      const otrosDeMixtos = movimientos
        .filter(m => m.tipo === "INGRESO" && (m.concepto.includes(" - Tarjeta") || m.concepto.includes(" - Transferencia")))
        .filter(m => {
          const match = m.concepto.match(/Venta POS #(\d+)/);
          return match ? mixedSaleIds.has(Number(match[1])) : false;
        })
        .reduce((sum, m) => sum + Number(m.monto), 0);

      const abonosTransferenciaTarjeta = movimientos
        .filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && (m.concepto.endsWith(" - Transferencia") || m.concepto.endsWith(" - Tarjeta")))
        .reduce((sum, m) => sum + Number(m.monto), 0)
        - movimientos
          .filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && (m.concepto.endsWith(" - Transferencia") || m.concepto.endsWith(" - Tarjeta")))
          .reduce((sum, m) => sum + Number(m.monto), 0);

      const totalVentasEfectivo = ventas.filter(v => v.metodo_pago === "Efectivo").reduce((sum, v) => sum + Number(v.total), 0) + efectivoDeMixtos;
      const totalTransferencias = ventas.filter(v => v.metodo_pago !== "Efectivo" && v.metodo_pago !== "Mixto" && v.metodo_pago !== "Crédito" && v.metodo_pago !== "Credito").reduce((sum, v) => sum + Number(v.total), 0) + otrosDeMixtos + Math.max(0, abonosTransferenciaTarjeta);
      const totalCredito = ventas.filter(v => v.metodo_pago === "Crédito" || v.metodo_pago === "Credito").reduce((sum, v) => sum + Number(v.total), 0);

      // 2. Obtener movimientos de caja (Egresos e Ingresos manuales)
      const ingresosManuales = movimientos.filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta")).reduce((sum, m) => sum + Number(m.monto), 0);
      const egresosManuales = movimientos.filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta")).reduce((sum, m) => sum + Number(m.monto), 0);

      // 3. Calcular monto teórico
      const montoCalculado = Number(caja.monto_inicial) + totalVentasEfectivo + ingresosManuales - egresosManuales;
      const diferencia = montoReal - montoCalculado;

      // 4. Cerrar caja
      await tx.cajas.update({
        where: { id_caja: idCaja },
        data: {
          id_usuario_cierra: firma.id_usuario,
          fecha_cierre: new Date(),
          monto_cierre_calc: montoCalculado,
          monto_cierre_real: montoReal,
          diferencia: diferencia,
          estado: "Cerrada"
        }
      });

      return {
        caja,
        totalVentasEfectivo,
        totalTransferencias,
        totalCredito,
        ingresosManuales,
        egresosManuales,
        montoCalculado,
        diferencia,
        numVentasEfe: ventas.filter(v => v.metodo_pago === 'Efectivo' || (v.metodo_pago === 'Mixto' && efectivoDeMixtos > 0)).length,
        numVentasTrans: ventas.filter(v => v.metodo_pago !== 'Efectivo' && v.metodo_pago !== 'Crédito' && v.metodo_pago !== 'Credito').length
      };
    });

    const {
      caja,
      totalVentasEfectivo,
      totalTransferencias,
      totalCredito,
      ingresosManuales,
      egresosManuales,
      montoCalculado,
      diferencia,
      numVentasEfe,
      numVentasTrans
    } = cierreResult;

    // 5. Preparar reporte para WhatsApp
    const usuarioAbreInfo = await prisma.usuarios.findUnique({ where: { id_usuario: caja.id_usuario_abre } });
    const usuarioCierraInfo = await prisma.usuarios.findUnique({ where: { id_usuario: firma.id_usuario } });

    let reporteWa = `*💵 REPORTE DE CIERRE DE CAJA #${idCaja}* 💵\n\n`;
    reporteWa += `*Apertura:* ${usuarioAbreInfo?.usuario} - ${formatHN(caja.fecha_apertura)}\n`;
    reporteWa += `*Cierre:* ${usuarioCierraInfo?.usuario} - ${formatHN(new Date())}\n\n`;
    
    reporteWa += `*💰 Fondo Inicial:* L. ${Number(caja.monto_inicial).toFixed(2)}\n`;
    reporteWa += `*📈 Ventas Efectivo (${numVentasEfe}):* L. ${totalVentasEfectivo.toFixed(2)}\n`;
    reporteWa += `*💳 Ventas Transf. (${numVentasTrans}):* L. ${totalTransferencias.toFixed(2)}\n`;
    reporteWa += `*🧾 Ventas a Crédito:* L. ${totalCredito.toFixed(2)} (No suma a caja)\n`;
    if (ingresosManuales > 0) reporteWa += `*➕ Ingresos Extras:* L. ${ingresosManuales.toFixed(2)}\n`;
    if (egresosManuales > 0) reporteWa += `*➖ Egresos/Gastos:* L. ${egresosManuales.toFixed(2)}\n`;
    
    reporteWa += `\n*🎯 Total Teórico Efectivo:* L. ${montoCalculado.toFixed(2)}\n`;
    reporteWa += `*💵 Efectivo Reportado:* L. ${montoReal.toFixed(2)}\n`;
    
    if (diferencia === 0) {
      reporteWa += `*✅ ESTADO:* CAJA CUADRADA PERFECTAMENTE\n`;
    } else if (diferencia > 0) {
      reporteWa += `*⚠️ ESTADO:* SOBRANTE DE L. ${Math.abs(diferencia).toFixed(2)}\n`;
    } else {
      reporteWa += `*❌ ESTADO:* FALTANTE DE L. ${Math.abs(diferencia).toFixed(2)}\n`;
    }

    if (denominacionesStr) {
      try {
        const d = JSON.parse(denominacionesStr);
        let desglose = "\n*Desglose de Efectivo Físico:*\n";
        if (Number(d.b500) > 0) desglose += `Billetes de 500: ${d.b500}\n`;
        if (Number(d.b100) > 0) desglose += `Billetes de 100: ${d.b100}\n`;
        if (Number(d.b50) > 0) desglose += `Billetes de 50: ${d.b50}\n`;
        if (Number(d.b20) > 0) desglose += `Billetes de 20: ${d.b20}\n`;
        if (Number(d.b10) > 0) desglose += `Billetes de 10: ${d.b10}\n`;
        if (Number(d.b5) > 0) desglose += `Billetes de 5: ${d.b5}\n`;
        if (Number(d.b2) > 0) desglose += `Billetes de 2: ${d.b2}\n`;
        if (Number(d.b1) > 0) desglose += `Billetes de 1: ${d.b1}\n`;
        if (Number(d.monedas) > 0) desglose += `Total en Monedas: L. ${d.monedas}\n`;
        reporteWa += desglose;
      } catch (e) {}
    }

    if (fondoFlotante && fondoFlotante > 0) {
      reporteWa += `\n*🔰 Fondo de Cambio:* El cajero reporta que dejó L. ${fondoFlotante.toFixed(2)} en caja como cambio para el siguiente turno. El remanente (L. ${(montoReal - fondoFlotante).toFixed(2)}) debe depositarse o entregarse en sobre.\n`;
    }

    try {
      await enviarReporteCierrePorCorreo(idCaja);
    } catch (emailErr) {
      console.error("Error al enviar el correo de cierre:", emailErr);
    }

    return { success: true, data: { diferencia, reporteTexto: reporteWa } };
  } catch (error: any) {
    await logError("Caja", "Error al cerrar caja", error);
    return { success: false, error: error.message };
  }
}

export async function forzarCierreCaja(idCaja: number, passwordFirma: string) {
  try {
    const firma = await verificarFirma(passwordFirma);
    if (!firma.success || !firma.id_usuario) return { success: false, error: firma.error };

    const adminCheck = await prisma.usuarios.findUnique({ where: { id_usuario: firma.id_usuario } });
    if (!adminCheck || adminCheck.rol !== "Administrador") {
      return { success: false, error: "Solo un Administrador puede forzar el cierre de caja." };
    }

    await prisma.$transaction(async (tx) => {
      const caja = await tx.cajas.findUnique({ where: { id_caja: idCaja } });
      if (!caja || caja.estado !== "Abierta") {
        throw new Error("La caja ya no está abierta o ya fue cerrada previamente.");
      }

      const ventas = await tx.ventas.findMany({ where: { id_caja: idCaja, estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] } } });
      const mixedSaleIds = new Set(ventas.filter(v => v.metodo_pago === "Mixto").map(v => v.id_venta));
      const movimientos = await tx.movimientos_Caja.findMany({ where: { id_caja: idCaja } });

      const efectivoDeMixtos = movimientos
        .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Efectivo"))
        .filter(m => {
          const match = m.concepto.match(/Venta POS #(\d+)/);
          return match ? mixedSaleIds.has(Number(match[1])) : false;
        })
        .reduce((sum, m) => sum + Number(m.monto), 0);

      const totalVentasEfectivo = ventas.filter(v => v.metodo_pago === "Efectivo").reduce((sum, v) => sum + Number(v.total), 0) + efectivoDeMixtos;
      const ingresosManuales = movimientos.filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta")).reduce((sum, m) => sum + Number(m.monto), 0);
      const egresosManuales = movimientos.filter(m => m.tipo === "EGRESO" && !m.concepto.startsWith("Anulaci") && !m.concepto.endsWith(" - Transferencia") && !m.concepto.endsWith(" - Tarjeta")).reduce((sum, m) => sum + Number(m.monto), 0);

      const montoCalculado = Number(caja.monto_inicial) + totalVentasEfectivo + ingresosManuales - egresosManuales;

      await tx.cajas.update({
        where: { id_caja: idCaja },
        data: {
          id_usuario_cierra: firma.id_usuario,
          fecha_cierre: new Date(),
          monto_cierre_calc: montoCalculado,
          monto_cierre_real: montoCalculado,
          diferencia: 0,
          estado: "Cerrada"
        }
      });
    });

    try {
      await enviarReporteCierrePorCorreo(idCaja);
    } catch (emailErr) {
      console.error("Error al enviar el correo de cierre forzado:", emailErr);
    }

    return { success: true, data: { diferencia: 0, reporteTexto: "Cierre forzado administrativo completado exitosamente.\n\nEl sistema ajustó el cierre real al monto teórico automáticamente." } };
  } catch (error: any) {
    await logError("Caja", "Error al forzar cierre de caja", error);
    return { success: false, error: error.message };
  }
}
export async function obtenerHistorialCajas(idTienda: number) { try { const cajas = await prisma.cajas.findMany({ where: { IdTienda: idTienda, estado: 'Cerrada' }, include: { UsuarioAbre: { select: { usuario: true } }, UsuarioCierra: { select: { usuario: true } } }, orderBy: { fecha_cierre: 'desc' }, take: 50 }); return { success: true, data: cajas }; } catch (e:any) { return { success: false, error: e.message }; } }
