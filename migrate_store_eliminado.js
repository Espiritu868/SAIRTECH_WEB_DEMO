const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Iniciando sincronización de estado eliminado a InventarioTiendas...');
  const inventarios = await prisma.inventarioTiendas.findMany({
    include: { Producto: true }
  });

  let count = 0;
  for (const inv of inventarios) {
    if (inv.Producto && inv.Producto.eliminado) {
      await prisma.inventarioTiendas.update({
        where: { IdInventario: inv.IdInventario },
        data: { eliminado: true }
      });
      count++;
    }
  }

  console.log(`Migración completada. Se marcaron como eliminados ${count} registros locales.`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
