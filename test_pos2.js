const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const storeId = 1;
  const term = "test";
  const searchWords = [term];
  const categoryId = undefined;

  try {
    const inventario = await prisma.inventarioTiendas.findMany({
      where: {
        IdTienda: storeId,
        OR: [{ eliminado: false }, { eliminado: null }],
        Producto: {
          ...(categoryId ? { id_categoria: categoryId } : {}),
          ...(searchWords.length > 0 ? {
            AND: searchWords.map(word => ({
              OR: [
                { codigo_barras: { equals: term } },
                { codigo_barras: { contains: word } },
                { nombre_producto: { contains: word } }
              ]
            }))
          } : {})
        }
      },
      include: {
        Producto: {
          include: {
            Categoria: true,
            Variantes: {
              include: { Inventarios: true }
            }
          }
        }
      }
    });
    console.log("InventarioTiendas success:", inventario.length);
  } catch (e) {
    console.error("InventarioTiendas error:", e);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
