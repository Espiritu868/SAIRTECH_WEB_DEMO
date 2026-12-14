const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const storeId = 1;
  const term = "test";
  const searchWords = [term];

  try {
    await prisma.productoVariantes.findFirst({
      where: { codigo_barras: term, OR: [{ eliminado: false }, { eliminado: null }] },
    });
    console.log("varianteExacta OK");
  } catch(e) { console.error("varianteExacta ERROR:", e.message); }

  try {
    await prisma.inventarioTiendas.findMany({
      where: {
        IdTienda: storeId,
        OR: [{ eliminado: false }, { eliminado: null }],
      },
    });
    console.log("InventarioTiendas OK");
  } catch(e) { console.error("InventarioTiendas ERROR:", e.message); }

  try {
    await prisma.inventario_Knijico.findMany({
      where: {
        IdTienda: storeId,
        Pantalla: {
          OR: [{ eliminado: false }, { eliminado: null }],
        }
      }
    });
    console.log("Knijico OK");
  } catch(e) { console.error("Knijico ERROR:", e.message); }

  try {
    await prisma.inventario_Defectuoso.findMany({
      where: {
        IdTienda: storeId,
        OR: [{ eliminado: false }, { eliminado: null }],
      }
    });
    console.log("Defectuoso OK");
  } catch(e) { console.error("Defectuoso ERROR:", e.message); }

  try {
    await prisma.ordenes_Reparacion.findMany({
      where: {
        IdTienda: storeId,
        estado: { not: 'Entregado' },
        OR: [{ eliminado: false }, { eliminado: null }],
      }
    });
    console.log("Reparacion OK");
  } catch(e) { console.error("Reparacion ERROR:", e.message); }

}

main().catch(console.error).finally(() => prisma.$disconnect());
