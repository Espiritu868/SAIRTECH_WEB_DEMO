const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const ubicaciones = [
    { id: 15, name: "-9" },
    { id: 14, name: "CAJA PLACAS" },
    { id: 12, name: "GAVETA BANDEJAS SIM" },
    { id: 11, name: "GAVETA MODULOS" },
    { id: 13, name: "PLACAS" },
    { id: 9, name: "T.VIDRIOS" },
    { id: 8, name: "TABLA 1" },
    { id: 10, name: "TABLA 2" },
    { id: 7, name: "TABLA 3" },
    { id: 6, name: "TABLA 4" },
    { id: 1, name: "Vitrina 1" },
    { id: 2, name: "Vitrina 2" },
    { id: 3, name: "Vitrina 3" },
    { id: 4, name: "Vitrina 4" },
    { id: 5, name: "Vitrina 5" }
  ];

  try {
    for (const ub of ubicaciones) {
      try {
        await prisma.$executeRawUnsafe(`SET IDENTITY_INSERT Ubicaciones ON; INSERT INTO Ubicaciones (id_ubicacion, IdTienda, nombre_ubicacion) VALUES (${ub.id}, 1, '${ub.name}'); SET IDENTITY_INSERT Ubicaciones OFF;`);
        console.log(`Inserted ${ub.name}`);
      } catch (e) {
        console.error(`Error with ${ub.name}:`, e.message);
      }
    }
  } catch (error) {
    console.error("General error:", error);
  } finally {
    await prisma.$disconnect();
  }
}
main();
