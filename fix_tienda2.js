const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe(`
    SET IDENTITY_INSERT Tiendas ON;
    INSERT INTO Tiendas (IdTienda, Nombre, Direccion, Estado) 
    VALUES (2, 'SairTech Centro', 'Centro', 'Activo');
    SET IDENTITY_INSERT Tiendas OFF;
  `);
  console.log('Done');
}

main().finally(() => prisma.$disconnect());
