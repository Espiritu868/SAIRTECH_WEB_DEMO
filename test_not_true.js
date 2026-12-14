const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    const res = await prisma.inventario_Knijico.findMany({
      where: {
        Pantalla: { eliminado: { not: true } }
      }
    });
    console.log("Success:", res.length);
  } catch(e) {
    console.error("Error:", e.message);
  }
}
main().finally(() => prisma.$disconnect());
