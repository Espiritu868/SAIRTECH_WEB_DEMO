const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// Use regex to match any character between r and n
content = content.replace(/Patr.n Visual/g, 'Patrón Visual');
content = content.replace(/Patr.n/g, 'Patrón');

fs.writeFileSync(file, content);
console.log('Fixed Patron Visual reliably');
