const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'createProducto, getKardexHistory',
  'createProducto, updateProducto, eliminarProducto, getKardexHistory'
);

fs.writeFileSync(file, content);
console.log('Patched imports');
