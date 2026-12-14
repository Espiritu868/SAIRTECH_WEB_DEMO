const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const data = fs.readFileSync('C:\\SAIRTECH_SYSTEM_WEB\\bd\\db_sairtech_muestra_total.sql', 'utf8');
  const lines = data.split('\n');
  
  let insertLotes = "";
  let insertPantallas = "";
  
  for (const line of lines) {
    const normalized = line.toLowerCase().replace(/insert\s+into/g, 'insert into');
    if (normalized.startsWith('insert into `lotes_knijico`')) {
      insertLotes = line.replace(/`/g, '');
    }
    if (normalized.startsWith('insert into `pantallas_knijico`')) {
      insertPantallas = line.replace(/`/g, '');
    }
  }
  
  try {
    if (insertLotes) {
       console.log("Executing lotes...");
       
       await prisma.$executeRawUnsafe(`ALTER TABLE Pantallas_Knijico DROP CONSTRAINT FK_Pantalla_Lote`).catch(()=>console.log('No FK_Pantalla_Lote'));
       await prisma.$executeRawUnsafe(`ALTER TABLE Lotes_Knijico DROP CONSTRAINT Lotes_Knijico_IdTienda_fkey`).catch(()=>console.log('No Lotes_Knijico_IdTienda_fkey'));
       
       const constraintsRes = await prisma.$queryRawUnsafe(`
          SELECT name FROM sys.default_constraints 
          WHERE parent_object_id = OBJECT_ID('Lotes_Knijico') 
          AND parent_column_id = (SELECT column_id FROM sys.columns WHERE name = 'IdTienda' AND object_id = OBJECT_ID('Lotes_Knijico'))
       `);
       if (constraintsRes.length > 0) {
           await prisma.$executeRawUnsafe(`ALTER TABLE Lotes_Knijico DROP CONSTRAINT ${constraintsRes[0].name}`);
       }
       
       await prisma.$executeRawUnsafe(`DELETE FROM Pantallas_Knijico`);
       await prisma.$executeRawUnsafe(`DELETE FROM Lotes_Knijico`);
       
       await prisma.$executeRawUnsafe(`ALTER TABLE Lotes_Knijico DROP COLUMN IdTienda`).catch(()=>console.log('No IdTienda column'));
       const lotesQuery = `
       SET IDENTITY_INSERT Lotes_Knijico ON;
       ${insertLotes};
       SET IDENTITY_INSERT Lotes_Knijico OFF;
       `;
       await prisma.$executeRawUnsafe(lotesQuery);
       await prisma.$executeRawUnsafe(`ALTER TABLE Lotes_Knijico ADD IdTienda INT NOT NULL DEFAULT 1`);
       
       await prisma.$executeRawUnsafe(`ALTER TABLE Lotes_Knijico ADD CONSTRAINT Lotes_Knijico_IdTienda_fkey FOREIGN KEY (IdTienda) REFERENCES Tiendas(IdTienda) ON DELETE CASCADE ON UPDATE CASCADE`);
    }
    if (insertPantallas) {
       console.log("Executing pantallas...");
       const pantallasQuery = `
       SET IDENTITY_INSERT Pantallas_Knijico ON;
       ${insertPantallas};
       SET IDENTITY_INSERT Pantallas_Knijico OFF;
       `;
       await prisma.$executeRawUnsafe(pantallasQuery);
       await prisma.$executeRawUnsafe(`ALTER TABLE Pantallas_Knijico ADD CONSTRAINT FK_Pantalla_Lote FOREIGN KEY (id_lote) REFERENCES Lotes_Knijico(id_lote) ON DELETE CASCADE`);
    }
    console.log("Done");
  } catch (e) {
    console.error(e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
