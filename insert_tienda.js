const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe('SET IDENTITY_INSERT Tiendas ON');
  await prisma.tiendas.create({
    data: {
      IdTienda: 2,
      Nombre: 'SairTech Centro',
      Direccion: 'Centro',
      Estado: 'Activo'
    }
  });
  await prisma.$executeRawUnsafe('SET IDENTITY_INSERT Tiendas OFF');
  console.log('Tienda 2 creada exitosamente.');
}

main().catch(e => {
  console.error(e);
}).finally(async () => {
  await prisma.$disconnect();
});
