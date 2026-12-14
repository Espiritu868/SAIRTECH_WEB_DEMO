const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const res = await prisma.pantallas_Knijico.findMany({
    where: { eliminado: { not: true } }
  });
  console.log('Result with { not: true }:', res.length);

  const res2 = await prisma.pantallas_Knijico.findMany({
    where: { OR: [{ eliminado: false }, { eliminado: null }] }
  });
  console.log('Result with OR [false, null]:', res2.length);
}
main().catch(console.error).finally(() => prisma.$disconnect());
