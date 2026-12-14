const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("Iniciando backfill de precios a InventarioTiendas...");
  
  // Get all InventarioTiendas records with their associated product
  const inventarios = await prisma.inventarioTiendas.findMany({
    include: {
      Producto: {
        select: {
          precio_compra: true,
          precio_venta: true
        }
      }
    }
  });

  console.log(`Encontrados ${inventarios.length} registros de inventario.`);

  let updatedCount = 0;
  for (const inv of inventarios) {
    if (inv.Producto) {
      await prisma.inventarioTiendas.update({
        where: { IdInventario: inv.IdInventario },
        data: {
          precio_compra: inv.Producto.precio_compra,
          precio_venta: inv.Producto.precio_venta
        }
      });
      updatedCount++;
    }
  }

  console.log(`Backfill completado exitosamente. Se actualizaron ${updatedCount} registros.`);
}

main()
  .catch(e => {
    console.error("Error durante la migracion:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
