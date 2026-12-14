const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/\uFFFD/g, 'ó');

fs.writeFileSync(file, content);
console.log('Done replacements');
