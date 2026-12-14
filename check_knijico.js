const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const res = await prisma.pantallas_Knijico.findMany({ include: { Lote: true } });
  console.log('Total in DB:', res.length);
  if (res.length > 0) {
    console.log('Sample record:', res[0]);
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
