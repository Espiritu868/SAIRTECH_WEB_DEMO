const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("Iniciando actualización de costos para Pantallas Knijico...");

  // Buscar todas las ventas donde costo es 0 y es Knijico
  const detalles = await prisma.detalles_Venta.findMany({
    where: {
      costo_unitario: 0,
      descripcion: { contains: 'KNIJICO' }
    }
  });

  console.log(`Se encontraron ${detalles.length} detalles de venta sin costo.`);

  let actualizados = 0;

  for (const det of detalles) {
    // Ejemplo de descripcion: "PANTALLA KNIJICO: LCD KNIJICO SAMSUNG A23 4G / A235"
    // O: "[KNIJICO] LCD KNIJICO SAMSUNG A23 4G / A235 (Lote: Global, Caja: 1) [IDP:115]"
    let modelo = det.descripcion;

    if (modelo.startsWith('PANTALLA KNIJICO: ')) {
      modelo = modelo.replace('PANTALLA KNIJICO: ', '').trim();
    }
    
    // Buscar si hay IDP
    const idpMatch = det.descripcion.match(/\[IDP:(\d+)\]/);
    if (idpMatch) {
       const idPantalla = parseInt(idpMatch[1]);
       const pantalla = await prisma.pantallas_Knijico.findUnique({ where: { id_pantalla: idPantalla } });
       if (pantalla && pantalla.precio_compra > 0) {
           await prisma.detalles_Venta.update({
               where: { id_detalle: det.id_detalle },
               data: { costo_unitario: pantalla.precio_compra }
           });
           actualizados++;
           continue;
       }
    }

    // Buscar la pantalla en Pantallas_Knijico por el modelo_equipo (match exacto o parcial)
    // El modelo_equipo podría ser exactamente "LCD KNIJICO SAMSUNG A23 4G / A235"
    const pantallas = await prisma.pantallas_Knijico.findMany({
      where: {
        modelo_equipo: modelo
      },
      take: 1
    });

    if (pantallas.length > 0 && pantallas[0].precio_compra > 0) {
      await prisma.detalles_Venta.update({
        where: { id_detalle: det.id_detalle },
        data: { costo_unitario: pantallas[0].precio_compra }
      });
      actualizados++;
    } else {
      // Intentar una busqueda mas flexible
      const modeloCorto = modelo.split('(')[0].replace('[KNIJICO]', '').trim();
      const pantallasFlex = await prisma.pantallas_Knijico.findMany({
          where: { modelo_equipo: { contains: modeloCorto } },
          take: 1
      });
      if (pantallasFlex.length > 0 && pantallasFlex[0].precio_compra > 0) {
        await prisma.detalles_Venta.update({
          where: { id_detalle: det.id_detalle },
          data: { costo_unitario: pantallasFlex[0].precio_compra }
        });
        actualizados++;
      }
    }
  }

  console.log(`Se actualizaron ${actualizados} costos de detalles de venta.`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
