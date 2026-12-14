const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runMigration() {
  try {
    const check = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'Categorias_Productos' AND COLUMN_NAME = 'politicas_garantia'
    `);

    if (check[0].cnt > 0) {
      console.log('✓ Columna politicas_garantia ya existe en Categorias_Productos. No se requiere acción.');
    } else {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE dbo.Categorias_Productos ADD politicas_garantia NVARCHAR(MAX);
      `);
      console.log('✅ Columna politicas_garantia agregada exitosamente a Categorias_Productos');
      console.log('📋 BITÁCORA: 2026-09-02 - ALTER TABLE Categorias_Productos ADD politicas_garantia');
    }
  } catch (error) {
    console.error('❌ Error ejecutando migración:', error);
  } finally {
    await prisma.$disconnect();
  }
}

runMigration();
