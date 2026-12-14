const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const term = '7000000000115'.toLowerCase();
    
    const knijico = await prisma.inventario_Knijico.findMany({
      where: {
        IdTienda: 1,
        Pantalla: {
          codigo_barras: { equals: term }
        }
      },
      include: {
        Pantalla: { include: { Lote: true } }
      }
    });

    const knijicoItems = knijico.map((k) => ({
      type: 'knijico',
      id: k.id_pantalla,
      codigo: k.Pantalla.codigo_barras,
      nombre: `[KNIJICO] ${k.Pantalla.modelo_equipo}`,
      costo: Number(k.Pantalla.precio_compra),
    }));
    console.log(knijicoItems);
}
main();
