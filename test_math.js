const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function test() {
  const caja = await prisma.cajas.findFirst({ where: { estado: 'Abierta' }});
  if (!caja) return console.log('No open caja');
  
  const ventas = await prisma.ventas.findMany({ where: { id_caja: caja.id_caja, metodo_pago: 'Efectivo', estado: { notIn: ['Anulada', 'Anulado', 'ANULADA', 'Cancelada'] } } });
  const ventas_efectivo = ventas.reduce((sum, v) => sum + Number(v.total), 0);
  
  const movimientos = await prisma.movimientos_Caja.findMany({ where: { id_caja: caja.id_caja } });
  const totalIngresos = movimientos.filter(m => m.tipo === 'INGRESO' && !m.concepto.startsWith('Venta POS') && !m.concepto.endsWith(' - Transferencia') && !m.concepto.endsWith(' - Tarjeta') && !m.concepto.endsWith(' - CrAcdito') && !m.concepto.endsWith(' - Credito')).reduce((sum, m) => sum + Number(m.monto), 0);
  const totalEgresos = movimientos.filter(m => m.tipo === 'EGRESO' && !m.concepto.startsWith('Anulaci')).reduce((sum, m) => sum + Number(m.monto), 0);
  
  console.log({
    monto_inicial: Number(caja.monto_inicial),
    ventas_efectivo,
    totalIngresos,
    totalEgresos,
    teorico: Number(caja.monto_inicial) + ventas_efectivo + totalIngresos - totalEgresos
  });
  
  console.log('Movimientos INGRESO validos:', movimientos.filter(m => m.tipo === 'INGRESO' && !m.concepto.startsWith('Venta POS') && !m.concepto.endsWith(' - Transferencia') && !m.concepto.endsWith(' - Tarjeta') && !m.concepto.endsWith(' - CrAcdito') && !m.concepto.endsWith(' - Credito')).map(m => m.concepto + ' ' + m.monto));
  console.log('Movimientos EGRESO validos:', movimientos.filter(m => m.tipo === 'EGRESO' && !m.concepto.startsWith('Anulaci')).map(m => m.concepto + ' ' + m.monto));
}
test().then(() => prisma.$disconnect());
