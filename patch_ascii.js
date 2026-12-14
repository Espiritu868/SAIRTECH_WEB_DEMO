const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

const bad = String.fromCharCode(65533);
const good = String.fromCharCode(243); // 'ó'
content = content.split(bad).join(good);

fs.writeFileSync(file, content);
console.log('Fixed UFFFD using ascii codes');
