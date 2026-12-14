const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'onChange={(e) => setUbFormName(e.target.value)}',
  'onChange={(e) => setUbFormName(e.target.value.toUpperCase())}'
);

content = content.replace(
  'onChange={(e) => setNewProvName(e.target.value)}',
  'onChange={(e) => setNewProvName(e.target.value.toUpperCase())}'
);

fs.writeFileSync(file, content);
console.log('Fixed mayus in inventario client');
