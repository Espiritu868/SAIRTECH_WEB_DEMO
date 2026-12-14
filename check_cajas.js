const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const cajas = await prisma.cajas.findMany({ orderBy: { id_caja: 'desc' }, take: 5 });
  console.log(cajas);
}
run();
