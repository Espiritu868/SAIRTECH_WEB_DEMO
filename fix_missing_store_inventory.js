const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Buscando sucursales con productos faltantes en el inventario...');
  
  const tiendas = await prisma.tiendas.findMany();
  const productos = await prisma.productos.findMany();
  
  if (productos.length === 0) {
    console.log('No hay productos en la base de datos.');
    return;
  }
  
  let totalInsertados = 0;

  for (const tienda of tiendas) {
    // Buscar qué productos ya tiene esta tienda
    const inventarioExistente = await prisma.inventarioTiendas.findMany({
      where: { IdTienda: tienda.IdTienda },
      select: { id_producto: true }
    });
    
    const idsExistentes = new Set(inventarioExistente.map(i => i.id_producto));
    
    // Filtrar los productos que NO están en esta tienda
    const productosFaltantes = productos.filter(p => !idsExistentes.has(p.id_producto));
    
    if (productosFaltantes.length > 0) {
      console.log(`Tienda ${tienda.Nombre} (ID: ${tienda.IdTienda}): Faltan ${productosFaltantes.length} productos. Asignando...`);
      
      const dataToInsert = productosFaltantes.map(p => ({
        IdTienda: tienda.IdTienda,
        id_producto: p.id_producto,
        stock: 0,
        stock_minimo: 5,
        id_ubicacion: null,
        precio_compra: Number(p.precio_compra || 0),
        precio_venta: Number(p.precio_venta || 0),
        eliminado: false
      }));
      
      await prisma.inventarioTiendas.createMany({
        data: dataToInsert
      });
      
      totalInsertados += productosFaltantes.length;
    } else {
      console.log(`Tienda ${tienda.Nombre} (ID: ${tienda.IdTienda}): Inventario completo.`);
    }
  }

  console.log(`\nProceso finalizado. Se asignaron ${totalInsertados} registros de inventario faltantes en total.`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
