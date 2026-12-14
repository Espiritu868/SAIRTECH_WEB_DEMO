const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  try {
    console.log("Adding columns to Ventas...");
    await prisma.$executeRawUnsafe(`ALTER TABLE Ventas ADD estado NVARCHAR(50) DEFAULT 'Completada';`);
    await prisma.$executeRawUnsafe(`ALTER TABLE Ventas ADD motivo_anulacion NVARCHAR(MAX);`);
    await prisma.$executeRawUnsafe(`ALTER TABLE Ventas ADD fecha_anulacion DATETIME;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE Ventas ADD id_usuario_anula INT;`);
    console.log("Columns added successfully.");
  } catch (e) {
    console.log("Ventas columns already exist or error: ", e.message);
  }

  try {
    console.log("Creating Inventario_Defectuoso table...");
    await prisma.$executeRawUnsafe(`
      CREATE TABLE Inventario_Defectuoso (
        id_defecto INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        IdTienda INT NOT NULL,
        id_producto INT NOT NULL,
        cantidad INT NOT NULL,
        fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        id_usuario INT NOT NULL,
        motivo NVARCHAR(MAX) NOT NULL,
        estado NVARCHAR(50) DEFAULT 'Pendiente',
        CONSTRAINT FK_Inventario_Defectuoso_Tiendas FOREIGN KEY (IdTienda) REFERENCES Tiendas(IdTienda),
        CONSTRAINT FK_Inventario_Defectuoso_Productos FOREIGN KEY (id_producto) REFERENCES Productos(id_producto),
        CONSTRAINT FK_Inventario_Defectuoso_Usuarios FOREIGN KEY (id_usuario) REFERENCES Usuarios(id_usuario)
      );
    `);
    console.log("Table Inventario_Defectuoso created successfully.");
  } catch (e) {
    console.log("Table Inventario_Defectuoso already exists or error: ", e.message);
  }

  console.log("Done.");
}

main().catch(console.error).finally(() => prisma.$disconnect());
