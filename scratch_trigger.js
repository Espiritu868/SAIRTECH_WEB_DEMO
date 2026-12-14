const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const triggers = await prisma.$queryRawUnsafe('SELECT name, object_definition(object_id) as def FROM sys.triggers WHERE name LIKE \'%Venta%\'');
  console.log(JSON.stringify(triggers, null, 2));
}

main();
