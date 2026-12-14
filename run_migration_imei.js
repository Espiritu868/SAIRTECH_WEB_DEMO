const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runMigration() {
  try {
    // Verificar si el campo ya existe
    const check = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'Categorias_Productos' AND COLUMN_NAME = 'solicitar_identificador'
    `);

    if (check[0].cnt > 0) {
      console.log('✓ Campo solicitar_identificador ya existe. No se requiere acción.');
    } else {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE dbo.Categorias_Productos
        ADD solicitar_identificador BIT NOT NULL DEFAULT 0
      `);
      console.log('✅ Campo solicitar_identificador añadido exitosamente a Categorias_Productos');
      console.log('📋 BITÁCORA: 2026-09-02 - ALTER TABLE Categorias_Productos ADD solicitar_identificador BIT NOT NULL DEFAULT 0');
    }

    // Verificar resultado
    const result = await prisma.$queryRawUnsafe(`
      SELECT id_categoria, nombre_categoria, solicitar_identificador, dias_garantia, aplica_regalia, es_regalia 
      FROM dbo.Categorias_Productos ORDER BY id_categoria
    `);
    console.log('\nEstado actual de Categorias_Productos:');
    console.table(result);

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

runMigration();
