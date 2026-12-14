import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  try {
    const result = await prisma.$queryRawUnsafe(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'Tiendas'
    `);
    console.log(result);
  } catch (e) {
    console.error(e);
  }
}

main().finally(() => prisma.$disconnect());
