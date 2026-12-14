const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runMigration() {
  try {
    const check = await prisma.$queryRawUnsafe(`
      SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_NAME = 'Reclamos_Garantia'
    `);

    if (check[0].cnt > 0) {
      console.log('✓ Tabla Reclamos_Garantia ya existe. No se requiere acción.');
    } else {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE dbo.Reclamos_Garantia (
            id_reclamo INT IDENTITY(1,1) PRIMARY KEY,
            id_detalle_venta INT NOT NULL,
            fecha_reclamo DATETIME DEFAULT GETDATE(),
            id_usuario INT NOT NULL,
            estado NVARCHAR(50) DEFAULT 'En Revisión',
            notas_tecnico NVARCHAR(MAX),
            resolucion NVARCHAR(MAX),
            
            CONSTRAINT FK_Reclamos_Detalle FOREIGN KEY (id_detalle_venta) REFERENCES dbo.Detalles_Venta(id_detalle),
            CONSTRAINT FK_Reclamos_Usuario FOREIGN KEY (id_usuario) REFERENCES dbo.Usuarios(id_usuario)
        );
      `);
      console.log('✅ Tabla Reclamos_Garantia creada exitosamente');
      console.log('📋 BITÁCORA: 2026-09-02 - CREATE TABLE Reclamos_Garantia');
    }
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

runMigration();
