const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const sql = fs.readFileSync('../bd/db_sairtech_muestra_total.sql', 'utf8');
  
  // Find the INSERT INTO `kardex` (...) VALUES (...)
  const match = sql.match(/insert\s+into\s+`kardex`\((.*?)\)\s+values\s+(.*?);/si);
  if (!match) {
    console.log("No kardex inserts found.");
    return;
  }
  
  const valuesStr = match[2];
  
  const valGroups = [];
  let currentGroup = "";
  let inString = false;
  let escape = false;
  
  for (const char of valuesStr) {
    if (escape) {
      currentGroup += char;
      escape = false;
    } else if (char === '\\') {
      currentGroup += char;
      escape = true;
    } else if (char === "'") {
      inString = !inString;
      currentGroup += char;
    } else if (char === ')' && !inString) {
      currentGroup += char;
      valGroups.push(currentGroup);
      currentGroup = "";
    } else if (char === ',' && !inString && currentGroup === "") {
    } else {
      currentGroup += char;
    }
  }

  const records = [];
  for (let group of valGroups) {
    group = group.trim();
    if (group.startsWith('(')) group = group.substring(1, group.length - 1);
    
    const vals = [];
    let currVal = "";
    inString = false;
    escape = false;
    
    for (const char of group) {
      if (escape) {
        currVal += char;
        escape = false;
      } else if (char === '\\') {
        currVal += char;
        escape = true;
      } else if (char === "'") {
        inString = !inString;
        currVal += char;
      } else if (char === ',' && !inString) {
        vals.push(currVal);
        currVal = "";
      } else {
        currVal += char;
      }
    }
    vals.push(currVal);
    
    if (vals.length < 8) continue;
    
    const cleanStr = (s) => s === 'NULL' ? null : s.replace(/^'|'$/g, '').replace(/\\'/g, "'");
    
    const id_kardex = parseInt(vals[0]);
    const id_producto = parseInt(vals[1]); // Original product ID
    const id_usuario = parseInt(vals[2]);
    const fecha = cleanStr(vals[3]) ? new Date(cleanStr(vals[3])) : new Date();
    const tipo = cleanStr(vals[4]);
    const cantidad = parseInt(vals[5]);
    const stock = parseInt(vals[6]);
    const ref = cleanStr(vals[7]);
    
    records.push({
      IdTienda: 1, // Muestra Total
      id_producto,
      id_usuario,
      fecha_movimiento: fecha,
      tipo_movimiento: tipo,
      cantidad,
      stock_restante_despues: stock,
      referencia: ref
    });
  }

  console.log(`Found ${records.length} records in MySQL dump.`);
  
  // Get all existing Knijico screens
  const knijicoScreens = await prisma.pantallas_Knijico.findMany({ select: { id_pantalla: true } });
  const knijicoIds = new Set(knijicoScreens.map(k => k.id_pantalla));

  // Get all existing Kardex to prevent duplicate IDs (if they were already imported)
  const existingKardex = await prisma.kardex.findMany({ select: { id_kardex: true } });
  // We can't rely on id_kardex since we inserted without forcing ID. We can rely on timestamp/amount/etc, or just accept if the product is purely knijico it wasn't inserted.
  
  let success = 0;
  let errors = 0;
  
  for (const r of records) {
    // If the original id_producto is a Knijico Screen
    if (knijicoIds.has(r.id_producto)) {
      try {
        await prisma.kardex.create({
          data: {
            Tienda: { connect: { IdTienda: 1 } },
            Pantalla: { connect: { id_pantalla: r.id_producto } },
            Usuario: { connect: { id_usuario: r.id_usuario } },
            fecha_movimiento: r.fecha_movimiento,
            tipo_movimiento: r.tipo_movimiento,
            cantidad: r.cantidad,
            stock_restante_despues: r.stock_restante_despues,
            referencia: r.referencia
          }
        });
        success++;
      } catch (e) {
        errors++;
        console.error(e.message);
      }
    }
  }
  
  console.log(`Knijico Migration complete. Recovered: ${success}, Errors: ${errors}`);
}

main().finally(() => prisma.$disconnect());
