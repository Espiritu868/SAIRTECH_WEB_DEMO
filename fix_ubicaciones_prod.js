const mysql = require('mysql2/promise');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // This will connect to the DATABASE_URL in .env

async function main() {
  console.log("Conectando a MySQL local para extraer ubicaciones antiguas...");
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'db_sairtech'
  });

  const [rows] = await connection.execute("SELECT id_producto, ubicacion FROM productos WHERE ubicacion IS NOT NULL AND ubicacion != ''");
  console.log(`Se encontraron ${rows.length} productos con ubicación de texto en MySQL.`);

  console.log("Obteniendo las ubicaciones (IDs) de SQL Server (conectado vía prisma)...");
  const ubicaciones = await prisma.ubicaciones.findMany({
    where: { IdTienda: 1 }
  });

  const ubMap = {};
  for (const u of ubicaciones) {
    ubMap[u.nombre_ubicacion.toLowerCase().trim()] = u.id_ubicacion;
  }

  console.log("Mapeando productos en SQL Server...");
  let updated = 0;
  let unmapped = 0;

  for (const row of rows) {
    const ubName = row.ubicacion.toLowerCase().trim();
    const idUb = ubMap[ubName];

    if (idUb) {
      // Intentar actualizar el inventario de ese producto
      const res = await prisma.inventarioTiendas.updateMany({
        where: { id_producto: row.id_producto, IdTienda: 1 },
        data: { id_ubicacion: idUb }
      });
      if (res.count > 0) updated++;
    } else {
      unmapped++;
    }
  }

  console.log(`¡Éxito! Se actualizaron ${updated} productos con su ubicación correcta en SQL Server.`);
  if (unmapped > 0) {
    console.log(`Nota: Hubo ${unmapped} productos cuya ubicación antigua no existe en la nueva tabla.`);
  }

  await connection.end();
}

main()
  .then(() => {
    console.log("Migración finalizada.");
    return prisma.$disconnect();
  })
  .catch((e) => {
    console.error("Error en la migración:", e);
    prisma.$disconnect();
  });
