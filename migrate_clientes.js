const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const filePath = '../bd/db_sairtech_muestra_total.sql';
    const content = fs.readFileSync(filePath, 'utf8');

    // Find the line that inserts into clientes
    const lines = content.split('\n');
    let insertLine = '';
    for (const line of lines) {
        if (line.toLowerCase().startsWith('insert  into `clientes`') || line.toLowerCase().startsWith('insert into `clientes`')) {
            insertLine = line;
            break;
        }
    }

    if (!insertLine) {
        console.error("No se encontró el INSERT de clientes en el dump.");
        return;
    }

    // Clean up the query for SQL Server
    // MySQL: insert  into `clientes`(`id_cliente`,`numero_identidad`,`nombre`,`apellido`,`telefono`,`correo`) values ...
    // SQL Server: INSERT INTO Clientes (id_cliente, numero_identidad, nombre, apellido, telefono, correo) VALUES ...

    let cleanQuery = insertLine
        .replace(/insert  into `clientes`/i, "INSERT INTO Clientes")
        .replace(/`id_cliente`/g, "id_cliente")
        .replace(/`numero_identidad`/g, "numero_identidad")
        .replace(/`nombre`/g, "nombre")
        .replace(/`apellido`/g, "apellido")
        .replace(/`telefono`/g, "telefono")
        .replace(/`correo`/g, "correo");

    // Remove the trailing semicolon if it exists
    cleanQuery = cleanQuery.trim();
    if (cleanQuery.endsWith(';')) {
        cleanQuery = cleanQuery.slice(0, -1);
    }

    try {
        console.log("Insertando clientes...");
        const fullQuery = `
            SET IDENTITY_INSERT [dbo].[Clientes] ON;
            ${cleanQuery};
            SET IDENTITY_INSERT [dbo].[Clientes] OFF;
        `;
        await prisma.$executeRawUnsafe(fullQuery);
        console.log("¡Inserción masiva completada!");

    } catch (error) {
        console.error("Error al insertar:", error);
    } finally {
        await prisma.$disconnect();
    }
}

main();
