const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const caja = await prisma.cajas.findUnique({ where: { id_caja: 3 } });
  console.log('caja:', caja);
  
  const ventas = await prisma.ventas.findMany({ where: { id_caja: 3, metodo_pago: "Efectivo", estado: { not: "Anulada" } } });
  const totalVentasEfectivo = ventas.reduce((sum, v) => sum + Number(v.total), 0);
  console.log('totalVentasEfectivo:', totalVentasEfectivo);
  
  const movimientos = await prisma.movimientos_Caja.findMany({ where: { id_caja: 3 } });
  const ingresosManuales = movimientos.filter(m => m.tipo === "INGRESO" && !m.concepto.startsWith("Venta POS")).reduce((sum, m) => sum + Number(m.monto), 0);
  console.log('ingresosManuales:', ingresosManuales);
  
  console.log('movimientos:', movimientos);
}
run();
