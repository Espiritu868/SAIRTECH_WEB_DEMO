const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const v = await prisma.ventas.findFirst({ orderBy: { fecha_venta: 'desc' } });
  console.log('Ultima venta:', v.fecha_venta, v.fecha_venta.toISOString(), v.fecha_venta.getTimezoneOffset ? 'has offset' : '');
}
main().finally(() => prisma.$disconnect());
