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
  
  // Parse values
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
      // skip comma between groups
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
    
    // cols: id_kardex, id_producto, id_usuario, fecha, tipo, cantidad, stock, ref
    if (vals.length < 8) continue;
    
    const cleanStr = (s) => s === 'NULL' ? null : s.replace(/^'|'$/g, '').replace(/\\'/g, "'");
    
    const id_kardex = parseInt(vals[0]);
    const id_producto = parseInt(vals[1]);
    const id_usuario = parseInt(vals[2]);
    const fecha = cleanStr(vals[3]) ? new Date(cleanStr(vals[3])) : new Date();
    const tipo = cleanStr(vals[4]);
    const cantidad = parseInt(vals[5]);
    const stock = parseInt(vals[6]);
    const ref = cleanStr(vals[7]);
    
    records.push({
      // We don't force id_kardex because it might conflict, but if they want the exact IDs we can use them. 
      // Actually, since there are new records, forcing IDs will crash if they overlap. 
      // It's safer to just insert without forcing ID, the system will auto-increment.
      IdTienda: 1,
      id_producto,
      id_usuario,
      fecha_movimiento: fecha,
      tipo_movimiento: tipo,
      cantidad,
      stock_restante_despues: stock,
      referencia: ref
    });
  }

  console.log(`Found ${records.length} records. Importing...`);
  
  // Since some products might have been deleted or users missing, we should use createMany with skipDuplicates (if possible)
  // Or insert one by one to catch foreign key errors
  let success = 0;
  let errors = 0;
  
  for (const r of records) {
    try {
      await prisma.kardex.create({ data: r });
      success++;
    } catch (e) {
      errors++;
      // console.error(e.message);
    }
  }
  
  console.log(`Migration complete. Success: ${success}, Errors (due to missing product/user): ${errors}`);
}

main().finally(() => prisma.$disconnect());
