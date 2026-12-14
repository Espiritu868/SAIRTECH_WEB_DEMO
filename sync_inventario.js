const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const productos = await prisma.productos.findMany();
  let count = 0;
  for (const prod of productos) {
    const existeEnTienda2 = await prisma.inventarioTiendas.findFirst({
      where: { id_producto: prod.id_producto, IdTienda: 2 }
    });
    if (!existeEnTienda2) {
      await prisma.inventarioTiendas.create({
        data: {
          IdTienda: 2,
          id_producto: prod.id_producto,
          stock: 0,
          stock_minimo: 5,
          id_ubicacion: null
        }
      });
      count++;
    }
  }
  console.log('Synced ' + count + ' products to Tienda 2');
}

main().catch(console.error).finally(() => prisma.$disconnect());
