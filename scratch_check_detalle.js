const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const detalle = await prisma.detalles_Venta.findUnique({
    where: { id_detalle: 2298 },
    include: { Venta: true }
  });
  console.log("Detalle 2298:", detalle);
}
check().catch(console.error);
