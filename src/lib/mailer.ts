import nodemailer from 'nodemailer';
import { prisma } from './prisma';
import { getCorreosDestino } from './notificaciones';
import { formatHN } from './timezone';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.SMTP_USER || 'caesolutions504@gmail.com',
    pass: process.env.SMTP_PASS || 'rerw fogr seqo lmcc'
  }
});

export async function enviarReporteCierrePorCorreo(idCaja: number) {
  try {
    // 1. Obtener datos de la caja
    const caja = await prisma.cajas.findUnique({
      where: { id_caja: idCaja },
      include: {
        Tienda: true,
        UsuarioAbre: true,
        UsuarioCierra: true
      }
    });

    if (!caja) return;

    // 2. Obtener todas las ventas del día (asociadas a esa caja)
    const ventas = await prisma.ventas.findMany({
      where: {
        id_caja: idCaja,
        estado: { notIn: ["Anulada", "Anulado", "ANULADA", "Cancelada"] }
      },
      include: {
        Detalles_Venta: true
      }
    });

    // 3. Obtener Abonos durante esta caja
    const abonos = await prisma.abonos_Prestamo.findMany({
      where: {
        fecha: {
          gte: caja.fecha_apertura,
          lte: caja.fecha_cierre || new Date()
        },
        Prestamo: {
          IdTienda: caja.IdTienda
        }
      },
      include: {
        Prestamo: {
          include: {
            Venta: {
              include: { Detalles_Venta: true }
            }
          }
        }
      }
    });

    // 4. Calcular ganancias y movimientos
    let totalIngresosBrutos = 0; // Solo para mostrar el "Total Ventas" global
    let totalIngresosRealizados = 0; // Excluye crédito, incluye abonos
    let totalCostosRealizados = 0; // Excluye crédito, incluye costo de abonos
    
    let totalEfectivo = 0;
    let totalTarjeta = 0;
    let totalTransferencia = 0;
    let totalCredito = 0;

    const movimientos = await prisma.movimientos_Caja.findMany({
      where: { id_caja: idCaja }
    });

    const mixedSaleIds = new Set(ventas.filter(v => v.metodo_pago === "Mixto").map(v => v.id_venta));

    const efectivoDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Efectivo"))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const tarjetaDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Tarjeta"))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const transferenciaDeMixtos = movimientos
      .filter(m => m.tipo === "INGRESO" && m.concepto.includes(" - Transferencia"))
      .filter(m => {
        const match = m.concepto.match(/Venta POS #(\d+)/);
        return match ? mixedSaleIds.has(Number(match[1])) : false;
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const ingresosManuales = movimientos
      .filter(m => {
        if (m.tipo !== "INGRESO") return false;
        const cLower = (m.concepto || "").toLowerCase();
        return (
          !cLower.startsWith("venta pos") &&
          !cLower.endsWith(" - transferencia") &&
          !cLower.endsWith(" - tarjeta") &&
          !cLower.startsWith("abono a pr") &&
          !cLower.startsWith("liquidación global") &&
          !cLower.startsWith("liquidacion global")
        );
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const egresosManuales = movimientos
      .filter(m => {
        if (m.tipo !== "EGRESO") return false;
        const cLower = (m.concepto || "").toLowerCase();
        return (
          !cLower.startsWith("anulaci") &&
          !cLower.endsWith(" - transferencia") &&
          !cLower.endsWith(" - tarjeta")
        );
      })
      .reduce((sum, m) => sum + Number(m.monto), 0);

    ventas.forEach(v => {
      totalIngresosBrutos += Number(v.total);
      
      const isCredit = (v.metodo_pago === 'Credito' || v.metodo_pago === 'Crédito');

      if (v.metodo_pago === 'Efectivo') {
        totalEfectivo += Number(v.total);
      } else if (v.metodo_pago === 'Tarjeta') {
        totalTarjeta += Number(v.total);
      } else if (isCredit) {
        totalCredito += Number(v.total);
      } else if (v.metodo_pago === 'Mixto') {
        // El desglose de ventas mixtas se suma desde Movimientos_Caja (efectivoDeMixtos, tarjetaDeMixtos, transferenciaDeMixtos)
      } else {
        totalTransferencia += Number(v.total);
      }

      if (!isCredit) {
        totalIngresosRealizados += Number(v.total);
        v.Detalles_Venta.forEach(detalle => {
          const cantidad = detalle.cantidad;
          const costoUnitario = detalle.costo_unitario ? Number(detalle.costo_unitario) : 0;
          totalCostosRealizados += (costoUnitario * cantidad);
        });
      }
    });

    totalEfectivo += efectivoDeMixtos;
    totalTarjeta += tarjetaDeMixtos;
    totalTransferencia += transferenciaDeMixtos;

    // Desglosar métodos de pago de abonos registrados en Movimientos_Caja durante este turno
    const movimientosAbonosCaja = movimientos.filter(m => {
      if (m.tipo !== "INGRESO") return false;
      const cLower = (m.concepto || "").toLowerCase();
      return (
        cLower.startsWith("abono a pr") ||
        cLower.startsWith("liquidación global") ||
        cLower.startsWith("liquidacion global")
      );
    });

    const abonosTransferenciaCaja = movimientosAbonosCaja
      .filter(m => (m.concepto || "").toLowerCase().endsWith(" - transferencia"))
      .reduce((sum, m) => sum + Number(m.monto), 0);

    const abonosTarjetaCaja = movimientosAbonosCaja
      .filter(m => (m.concepto || "").toLowerCase().endsWith(" - tarjeta"))
      .reduce((sum, m) => sum + Number(m.monto), 0);

    // Calcular abonos
    let totalAbonosBruto = 0;
    abonos.forEach(abono => {
      const montoAbono = Number(abono.monto);
      totalIngresosRealizados += montoAbono;
      totalAbonosBruto += montoAbono;

      let costoAbono = 0;
      if (abono.Prestamo?.Venta?.Detalles_Venta) {
        let costoTotalVenta = 0;
        let totalVenta = Number(abono.Prestamo.Venta.total) || Number(abono.Prestamo.total);
        abono.Prestamo.Venta.Detalles_Venta.forEach(d => {
          costoTotalVenta += Number(d.costo_unitario || 0) * d.cantidad;
        });
        if (totalVenta > 0) {
          costoAbono = (montoAbono / totalVenta) * costoTotalVenta;
        }
      }
      totalCostosRealizados += costoAbono;
    });

    // Distribuir abonos según su método de pago real en caja (Efectivo vs Transferencia vs Tarjeta)
    const abonosEfectivoNeto = Math.max(0, totalAbonosBruto - abonosTransferenciaCaja - abonosTarjetaCaja);
    totalEfectivo += abonosEfectivoNeto;
    totalTransferencia += abonosTransferenciaCaja;
    totalTarjeta += abonosTarjetaCaja;

    const gananciaNeta = totalIngresosRealizados - totalCostosRealizados;
    const margen = totalIngresosRealizados > 0 ? ((gananciaNeta / totalIngresosRealizados) * 100).toFixed(2) : '0.00';

    // 4. Construir HTML
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); border: 1px solid #e5e7eb;">
        
        <div style="background: #0ea5e9; padding: 25px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: bold; letter-spacing: 1px;">REPORTE DE CIERRE DIARIO</h1>
          <p style="margin: 5px 0 0 0; opacity: 0.9;">${caja.Tienda?.Nombre || 'Sucursal'}</p>
        </div>

        <div style="padding: 30px;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 25px;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Caja #</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #111827;">${idCaja}</td>
            </tr>
            <tr style="border-top: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Fecha de Cierre</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #111827;">${formatHN(caja.fecha_cierre || new Date())}</td>
            </tr>
            <tr style="border-top: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Responsable</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #111827;">${caja.UsuarioCierra?.usuario || 'N/A'}</td>
            </tr>
          </table>

          <div style="background: #f8fafc; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 25px; border: 1px solid #e2e8f0;">
            <p style="margin: 0; color: #64748b; font-size: 13px; text-transform: uppercase; letter-spacing: 1px; font-weight: bold;">Ingreso Total por Ventas</p>
            <h2 style="margin: 10px 0 0 0; font-size: 36px; color: #10b981; font-weight: 900;">L. ${totalIngresosRealizados.toLocaleString('en-US', { minimumFractionDigits: 2 })}</h2>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
            <tr>
              <td style="padding: 12px 10px; background: #f1f5f9; border-radius: 6px 0 0 6px; color: #475569; font-size: 13px; font-weight: bold;">Costos de Mercadería</td>
              <td style="padding: 12px 10px; background: #f1f5f9; border-radius: 0 6px 6px 0; text-align: right; font-weight: bold; color: #ef4444;">- L. ${totalCostosRealizados.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr>
              <td style="padding: 12px 10px; border-bottom: 1px solid #e2e8f0; color: #475569; font-size: 13px; font-weight: bold;">Ganancia Neta Bruta</td>
              <td style="padding: 12px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #10b981;">+ L. ${gananciaNeta.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr>
              <td style="padding: 12px 10px; color: #475569; font-size: 13px; font-weight: bold;">Margen de Ganancia</td>
              <td style="padding: 12px 10px; text-align: right; font-weight: bold; color: #3b82f6;">${margen}%</td>
            </tr>
          </table>

          <h3 style="color: #1e293b; font-size: 16px; margin-bottom: 15px; border-bottom: 2px solid #f1f5f9; padding-bottom: 8px;">Desglose de Formas de Pago</h3>
          
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 25px; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #64748b;">Efectivo</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #1e293b;">L. ${totalEfectivo.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding: 8px 0; color: #64748b;">Tarjeta</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #1e293b;">L. ${totalTarjeta.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding: 8px 0; color: #64748b;">Transferencia</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #1e293b;">L. ${totalTransferencia.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding: 8px 0; color: #94a3b8;">Ventas al Crédito (No suman a caja)</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #94a3b8;">L. ${totalCredito.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
          </table>

          <h3 style="color: #1e293b; font-size: 16px; margin-bottom: 15px; border-bottom: 2px solid #f1f5f9; padding-bottom: 8px;">Cuadre de Caja (Efectivo)</h3>
          
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 25px; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #64748b;">Fondo Inicial</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #1e293b;">L. ${Number(caja.monto_inicial || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding: 8px 0; color: #64748b;">+ Ventas en Efectivo</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #1e293b;">L. ${totalEfectivo.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding: 8px 0; color: #64748b;">+ Ingresos Extra (Caja Chica)</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #1e293b;">L. ${ingresosManuales.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding: 8px 0; color: #64748b;">- Egresos y Gastos</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold; color: #ef4444;">- L. ${egresosManuales.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 2px solid #e2e8f0; background-color: #f8fafc;">
              <td style="padding: 10px 0 10px 10px; color: #1e293b; font-weight: bold;">TOTAL TEÓRICO ESPERADO</td>
              <td style="padding: 10px 10px 10px 0; text-align: right; font-weight: 900; color: #1e293b; font-size: 16px;">L. ${Number(caja.monto_cierre_calc || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
            <tr style="border-top: 1px solid #e2e8f0;">
              <td style="padding: 10px 0; color: #64748b; font-weight: bold;">EFECTIVO REPORTADO POR CAJERO</td>
              <td style="padding: 10px 0; text-align: right; font-weight: 900; color: #3b82f6; font-size: 16px;">L. ${Number(caja.monto_cierre_real || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            </tr>
          </table>

          <div style="background: ${Number(caja.diferencia) === 0 ? '#ecfdf5' : (Number(caja.diferencia) > 0 ? '#eff6ff' : '#fef2f2')}; 
                      border: 1px solid ${Number(caja.diferencia) === 0 ? '#10b981' : (Number(caja.diferencia) > 0 ? '#3b82f6' : '#ef4444')}; 
                      padding: 15px; border-radius: 8px; font-size: 14px; text-align: center; margin-bottom: 25px;">
            <p style="margin: 0; font-weight: bold; color: ${Number(caja.diferencia) === 0 ? '#059669' : (Number(caja.diferencia) > 0 ? '#1d4ed8' : '#b91c1c')};">
              ESTADO DEL CUADRE: 
              ${Number(caja.diferencia) === 0 ? 'CAJA CUADRADA EXACTA ✅' : (Number(caja.diferencia) > 0 ? 'SOBRANTE DE L. ' + Number(caja.diferencia).toFixed(2) : 'FALTANTE DE L. ' + Math.abs(Number(caja.diferencia)).toFixed(2))}
            </p>
          </div>

          <div style="background: #fffbeb; border: 1px solid #fef3c7; padding: 15px; border-radius: 8px; font-size: 12px; color: #92400e; text-align: center;">
            <p style="margin: 0;">Este reporte fue generado automáticamente por el sistema <strong>SairTech Intelligence</strong> al momento de ejecutar el cierre de caja.</p>
          </div>

        </div>
      </div>
    `;

    const targetEmails = await getCorreosDestino('cierre');
    if (targetEmails.length === 0) {
      console.log("No hay correos configurados para recibir el reporte de cierre.");
      return;
    }

    const mailOptions = {
      from: `SairTech Reports <${process.env.SMTP_USER || 'caesolutions504@gmail.com'}>`,
      to: targetEmails.join(', '),
      subject: `Reporte de Cierre y Ganancias - Caja #${idCaja} - ${caja.Tienda?.Nombre || 'Sairtech'}`,
      html: htmlContent
    };

    await transporter.sendMail(mailOptions);
    console.log("Reporte de cierre enviado exitosamente por correo a:", targetEmails.join(', '));
    
  } catch (error) {
    console.error("Error enviando reporte de cierre por correo:", error);
  }
}

export async function enviarOTPAnulacion(email: string, otpCode: string, idVenta: number) {
  try {
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); border: 1px solid #e5e7eb;">
        <div style="background: #ef4444; padding: 25px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: bold; letter-spacing: 1px;">CÓDIGO DE AUTORIZACIÓN</h1>
          <p style="margin: 5px 0 0 0; opacity: 0.9;">Anulación de Factura #${idVenta}</p>
        </div>
        <div style="padding: 30px; text-align: center;">
          <p style="color: #475569; font-size: 16px; margin-bottom: 20px;">Has solicitado anular una factura en el sistema. Utiliza el siguiente código para confirmar la acción:</p>
          <div style="background: #fef2f2; border: 2px dashed #fca5a5; border-radius: 8px; padding: 20px; display: inline-block; margin-bottom: 25px;">
            <h2 style="margin: 0; font-size: 40px; color: #dc2626; font-weight: 900; letter-spacing: 5px;">${otpCode}</h2>
          </div>
          <p style="color: #94a3b8; font-size: 13px;">Este código expirará en 10 minutos. Si no solicitaste esta acción, por favor ignora este correo.</p>
        </div>
      </div>
    `;

    const mailOptions = {
      from: 'SairTech Security <caesolutions504@gmail.com>',
      to: email,
      subject: `Código OTP para anular factura #${idVenta}`,
      html: htmlContent
    };

    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Error enviando OTP:", error);
    return false;
  }
}

export async function enviarOTPGenerico(email: string, otpCode: string, accion: string) {
  try {
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
        <h2 style="color: #0ea5e9; text-align: center;">Autorización Requerida</h2>
        <p>Se ha solicitado una acción crítica en el sistema SairTech.</p>
        <p><strong>Acción:</strong> ${accion}</p>
        
        <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #0f172a;">${otpCode}</span>
        </div>
        
        <p style="color: #64748b; font-size: 12px; text-align: center;">Este código expirará en 10 minutos. Si tú no solicitaste esto, ignora este correo.</p>
      </div>
    `;

    const mailOptions = {
      from: 'SairTech Security <caesolutions504@gmail.com>',
      to: email,
      subject: `Código de Seguridad OTP - SairTech`,
      html: htmlContent
    };

    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Error enviando OTP generico:", error);
    return false;
  }
}

export async function enviarRecordatorioPagos(detallesPago: Array<{ nombre: string, costoUSD: number, ciclo: string }>, totalUSD: number, totalHNL: number, tasaCambio: number) {
  try {
    let rowsHtml = '';
    detallesPago.forEach(item => {
      rowsHtml += `
        <tr>
          <td style="padding: 12px 10px; border-bottom: 1px solid #e2e8f0; color: #475569; font-size: 14px;">
            ${item.nombre} <br/> <span style="font-size: 11px; color: #94a3b8; text-transform: uppercase;">Cobro ${item.ciclo}</span>
          </td>
          <td style="padding: 12px 10px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #1e293b;">
            $ ${item.costoUSD.toFixed(2)}
          </td>
        </tr>
      `;
    });

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); border: 1px solid #e5e7eb;">
        <div style="background: #0f172a; padding: 25px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: bold; letter-spacing: 1px;">Sairtech Infraestructura</h1>
          <p style="margin: 5px 0 0 0; color: #cbd5e1;">Aviso de Cobro de Servicios en la Nube</p>
        </div>
        <div style="padding: 30px;">
          <p style="color: #475569; font-size: 16px; margin-bottom: 20px;">
            Este es un recordatorio automático del sistema SairTech para el pago de los servicios de infraestructura en la nube correspondientes a la fecha de hoy.
          </p>
          
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
            <thead style="background: #f8fafc;">
              <tr>
                <th style="padding: 10px; text-align: left; color: #64748b; font-size: 12px; border-bottom: 2px solid #e2e8f0;">SERVICIO</th>
                <th style="padding: 10px; text-align: right; color: #64748b; font-size: 12px; border-bottom: 2px solid #e2e8f0;">COSTO USD</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div style="background: #f1f5f9; border-radius: 8px; padding: 20px; margin-bottom: 25px; border: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
            <div style="flex: 1;">
              <p style="margin: 0; color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; font-weight: bold;">Tasa de Cambio (API)</p>
              <p style="margin: 5px 0 0 0; font-size: 14px; color: #334155;">$1.00 USD = L. ${tasaCambio.toFixed(4)} HNL</p>
            </div>
            <div style="flex: 1; text-align: right;">
              <p style="margin: 0; color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; font-weight: bold;">Total a Transferir</p>
              <h2 style="margin: 5px 0 0 0; font-size: 32px; color: #10b981; font-weight: 900;">L. ${totalHNL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
              <p style="margin: 0; font-size: 14px; color: #64748b;">(Equivalente a $${totalUSD.toFixed(2)})</p>
            </div>
          </div>

          <div style="background: #fffbeb; border: 1px solid #fef3c7; padding: 15px; border-radius: 8px; font-size: 12px; color: #92400e; text-align: center;">
            <p style="margin: 0;"><strong>Apin:</strong> Por favor realizar la transferencia de fondos a <strong>Ever</strong> hoy mismo para asegurar el pago del servidor y evitar la suspensión temporal de SairTech Web.</p>
          </div>
        </div>
      </div>
    `;

    const correosDestino = await getCorreosDestino('cierre');
    const mailOptions = {
      from: 'SairTech Billing <caesolutions504@gmail.com>',
      to: correosDestino.join(', '),
      subject: `[Cobro] Servicios SairTech Nube - $${totalUSD.toFixed(2)} USD`,
      html: htmlContent
    };

    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Error enviando recordatorio de pagos:", error);
    return false;
  }
}
