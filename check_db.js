const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  try {
    const tables = await prisma.$queryRawUnsafe("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE'");
    console.log("TABLES:", tables.map(t => t.TABLE_NAME));
    
    // Si existe la tabla, veamos sus columnas
    const knijicoExists = tables.some(t => t.TABLE_NAME.toLowerCase().includes('knijico'));
    if (knijicoExists) {
      const columns = await prisma.$queryRawUnsafe(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'pantallas_knijico'`);
      console.log("COLUMNS pantallas_knijico:", columns);
      
      const lotesColumns = await prisma.$queryRawUnsafe(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'lotes_knijico'`);
      console.log("COLUMNS lotes_knijico:", lotesColumns);
    }
  } catch(e) {
    console.error(e);
  } finally {
    await prisma.$disconnect();
  }
}
main();
