const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

const bad = String.fromCharCode(65533);
content = content.split(bad).join('ó');

fs.writeFileSync(file, content);
console.log('Fixed UFFFD characters everywhere');
