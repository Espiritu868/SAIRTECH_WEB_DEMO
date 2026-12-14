const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE Kardex ALTER COLUMN id_producto INT NULL;`);
    console.log("Column id_producto modified");
  } catch(e) { console.log(e.message) }
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE Kardex ADD id_pantalla INT NULL;`);
    console.log("Column id_pantalla added");
  } catch(e) { console.log(e.message) }
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE Kardex ADD CONSTRAINT FK_Kardex_Pantallas_Knijico FOREIGN KEY (id_pantalla) REFERENCES Pantallas_Knijico(id_pantalla) ON DELETE NO ACTION ON UPDATE NO ACTION;`);
    console.log("FK added");
  } catch(e) { console.log(e.message) }
  console.log("SQL applied!");
}
run().finally(() => prisma.$disconnect());
