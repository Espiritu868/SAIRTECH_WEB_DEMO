const fs = require('fs');
let file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/Patr\?n Visual/g, 'Patrón Visual');
content = content.replace(/Patrn Visual/g, 'Patrón Visual');
content = content.replace(/PatrA3n Visual/g, 'Patrón Visual');

fs.writeFileSync(file, content);
console.log('Fixed Patron Visual encoding');
