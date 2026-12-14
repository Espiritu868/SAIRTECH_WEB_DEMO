const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const dump = fs.readFileSync('../bd/db_sairtech_muestra_total.sql', 'utf8');
  const lines = dump.split('\n');
  
  let tiposSql = '';
  let marcasSql = '';

  for (let line of lines) {
    if (line.toLowerCase().startsWith('insert into `tipos_equipo`') || line.toLowerCase().startsWith('insert into tipos_equipo')) {
      tiposSql += line.replace(/`/g, '') + '\n';
    }
    if (line.toLowerCase().startsWith('insert into `marcas`') || line.toLowerCase().startsWith('insert into marcas')) {
      marcasSql += line.replace(/`/g, '') + '\n';
    }
  }

  if (tiposSql) {
    try {
      console.log('Insertando Tipos...');
      await prisma.$executeRawUnsafe('SET IDENTITY_INSERT [dbo].[Tipos_Equipo] ON;');
      await prisma.$executeRawUnsafe(tiposSql);
      await prisma.$executeRawUnsafe('SET IDENTITY_INSERT [dbo].[Tipos_Equipo] OFF;');
      console.log('Tipos OK');
    } catch (e) { console.error('Error en Tipos:', e); }
  } else {
    console.log('No se encontraron inserts de Tipos_Equipo');
  }

  if (marcasSql) {
    try {
      console.log('Insertando Marcas...');
      await prisma.$executeRawUnsafe('SET IDENTITY_INSERT [dbo].[Marcas] ON;');
      await prisma.$executeRawUnsafe(marcasSql);
      await prisma.$executeRawUnsafe('SET IDENTITY_INSERT [dbo].[Marcas] OFF;');
      console.log('Marcas OK');
    } catch (e) { console.error('Error en Marcas:', e); }
  } else {
    console.log('No se encontraron inserts de Marcas');
  }
}

main().then(() => prisma.$disconnect());
