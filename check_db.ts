import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const prestamos = await prisma.prestamos.findMany({
    orderBy: { fecha_creacion: 'desc' },
    take: 5,
    include: { Cliente: true, Venta: true }
  });
  console.log("PRESTAMOS:", JSON.stringify(prestamos, null, 2));
  
  const ventas = await prisma.ventas.findMany({
    orderBy: { fecha_venta: 'desc' },
    take: 5
  });
  console.log("VENTAS RECIENTES:", JSON.stringify(ventas, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
