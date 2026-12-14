const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const ventas = await prisma.ventas.findMany({
    where: {
      IdTienda: 1,
      fecha_venta: { gte: startOfMonth }
    },
    include: { Usuario: true, Detalles_Venta: { include: { Producto: true } } }
  });
  
  const userStats = {};
  for (const v of ventas) {
    const user = v.Usuario.usuario;
    if (!userStats[user]) userStats[user] = { total: 0, ganancia: 0 };
    
    userStats[user].total += Number(v.total);
    
    for (const d of v.Detalles_Venta) {
       const costo = d.Producto ? Number(d.Producto.precio_compra) : 0;
       userStats[user].ganancia += (Number(d.precio_unitario) - costo) * d.cantidad;
    }
  }
  console.log(userStats);
}

main().finally(() => prisma.$disconnect());
