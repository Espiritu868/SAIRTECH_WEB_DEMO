const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function test() {
  try {
    const storeId = 1;
    const inventario = await prisma.inventarioTiendas.findMany({
      where: { IdTienda: storeId },
      include: {
        Producto: {
          include: {
            Categoria: true,
            Variantes: {
              include: {
                Inventarios: {
                  where: { IdTienda: storeId }
                }
              }
            }
          }
        },
        Ubicacion: true
      },
      orderBy: { Producto: { id_producto: 'desc' } }
    });
    console.log('Success, found:', inventario.length);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await prisma.$disconnect();
  }
}
test();
