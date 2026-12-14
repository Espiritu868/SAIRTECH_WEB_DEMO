const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function test() {
  try {
    const storeId = 1;
    const config = await prisma.configuracion_Empresa.findFirst();
    const logoFallback = config?.logo_base64 || null;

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

    const data = inventario.map(inv => {
      let totalStock = inv.stock;
      if (inv.Producto.es_variable && inv.Producto.Variantes) {
        totalStock += inv.Producto.Variantes.reduce((sum, v) => {
          if (v.eliminado) return sum;
          return sum + (v.Inventarios?.[0]?.stock || 0);
        }, 0);
      }

      return {
        id_inventario: inv.IdInventario,
        id_producto: inv.id_producto,
        codigo_barras: inv.Producto.codigo_barras,
        nombre: inv.Producto.nombre_producto,
        categoria: inv.Producto.Categoria?.nombre_categoria || 'Sin Categoría',
        id_categoria: inv.Producto.id_categoria,
        id_proveedor: inv.Producto.id_proveedor,
        id_ubicacion: inv.id_ubicacion,
        stock_inicial: inv.stock,
        imagen_2: inv.Producto.imagen_2 || '',
        imagen_3: inv.Producto.imagen_3 || '',
        imagen_4: inv.Producto.imagen_4 || '',
        stock: totalStock,
        stock_minimo: inv.stock_minimo,
        precio_compra_base: Number(inv.Producto.precio_compra),
        precio_venta_base: Number(inv.Producto.precio_venta),
        precio_compra: Number(inv.precio_compra ?? inv.Producto.precio_compra),
        precio_venta: Number(inv.precio_venta ?? inv.Producto.precio_venta),
        precio_tecnico: Number(inv.Producto.precio_tecnico || 0),
        aplica_precio_tecnico: inv.Producto.aplica_precio_tecnico || false,
        ubicacion: inv.Ubicacion?.nombre_ubicacion || 'Sin Ubicación',
        eliminado: inv.eliminado ?? false,
        es_servicio: inv.Producto.es_servicio || false,
        es_variable: inv.Producto.es_variable || false,
        imagen_1: inv.Producto.imagen_1 || logoFallback,
        variantes: inv.Producto.Variantes?.filter(v => !v.eliminado).map(v => ({
          id_variante: v.id_variante,
          nombre_variante: v.nombre_variante,
          codigo_barras: v.codigo_barras || '',
          precio_compra: Number(v.Inventarios?.[0]?.precio_compra || v.precio_compra || 0),
          precio_venta: Number(v.Inventarios?.[0]?.precio_venta || v.precio_venta || 0),
          precio_tecnico: Number(v.Inventarios?.[0]?.precio_tecnico || v.precio_tecnico || 0),
          stock: v.Inventarios?.[0]?.stock || 0
        })) || []
      };
    });

    console.log('Success mapping, found:', data.length);
  } catch (e) {
    console.error('Error during mapping:', e.message);
  } finally {
    await prisma.$disconnect();
  }
}
test();
