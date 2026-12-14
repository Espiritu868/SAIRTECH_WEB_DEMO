const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe(
    SET IDENTITY_INSERT Tiendas ON;
    INSERT INTO Tiendas (IdTienda, Nombre, Direccion, Estado) 
    VALUES (2, 'SairTech Centro', 'Centro', 'Activo');
    SET IDENTITY_INSERT Tiendas OFF;
  );
  console.log('Tienda 2 creada exitosamente mediante raw sql.');
}

main().catch(e => {
  console.error(e);
}).finally(async () => {
  await prisma.$disconnect();
});
