const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const prisma = new PrismaClient();

async function main() {
    const c = fs.readFileSync('c:/SAIRTECH_SYSTEM_WEB/bd/3_DML_Migracion_Missing.sql','utf8');
    const inserts = c.match(/INSERT INTO Detalles_Venta.*?;/g);
    
    if(!inserts) {
        console.log("No inserts found");
        return;
    }
    
    console.log("Total to insert:", inserts.length);
    let count = 0;
    
    for (const sql of inserts) {
        try {
            await prisma.$executeRawUnsafe(`
                SET IDENTITY_INSERT Detalles_Venta ON;
                ${sql}
                SET IDENTITY_INSERT Detalles_Venta OFF;
            `);
            count++;
        } catch(e) {
            // Ignore if it already exists
            if (!e.message.includes("Violation of PRIMARY KEY constraint")) {
                console.log("Failed:", sql);
                console.log(e.message);
            }
        }
    }
    console.log("Successfully inserted/already existed:", count);
}
main().catch(console.error).finally(()=> prisma.$disconnect());
