const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

const badChar = String.fromCharCode(65533);
content = content.split(badChar).join('ó');

fs.writeFileSync(file, content);
console.log('Done 65533 replacements');
