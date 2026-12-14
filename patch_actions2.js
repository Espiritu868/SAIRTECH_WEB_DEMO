const fs = require('fs');
let c = fs.readFileSync('src/app/pos/actions.ts', 'utf8');

c = c.replace(/take: term \? 10 : 20\r?\n\s+\}\);/, "take: term ? 10 : 20,\n        orderBy: { id_cliente: 'desc' }\n      });");

fs.writeFileSync('src/app/pos/actions.ts', c);
console.log("Patched actions.ts successfully");
