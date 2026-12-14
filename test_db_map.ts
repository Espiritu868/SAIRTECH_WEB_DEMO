import { prisma } from "./src/lib/prisma";

async function test() {
  try {
    const idTienda = 1;
    const inventario = await prisma.inventarioTiendas.findMany({
      where: { IdTienda: idTienda },
      include: {
        Producto: {
          include: {
            Categoria: true
          }
        },
        Ubicacion: true
      },
      orderBy: { Producto: { nombre_producto: 'asc' } }
    });

    const data = inventario.map(inv => ({
      id_inventario: inv.IdInventario,
      id_producto: inv.id_producto,
      codigo_barras: inv.Producto.codigo_barras,
      nombre: inv.Producto.nombre_producto,
      categoria: inv.Producto.Categoria?.nombre_categoria || 'Sin Categoría',
      stock: inv.stock,
      stock_minimo: inv.stock_minimo,
      precio_venta: Number(inv.Producto.precio_venta),
      ubicacion: inv.Ubicacion?.nombre_ubicacion || 'Sin Ubicación'
    }));
    
    console.log("Map successful, items:", data.length);
  } catch (error) {
    console.error("ERROR QUERYING:", error);
  } finally {
    await prisma.$disconnect();
  }
}

test();
