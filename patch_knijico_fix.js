const fs = require('fs');
const file = 'src/app/inventario/PantallasKnijicoTab.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'codigo_barras: "",\n  const handleDeletePantalla',
  'codigo_barras: "",\n    estado: "Activa"\n  });\n\n  const handleDeletePantalla'
);

fs.writeFileSync(file, content);
console.log('Fixed syntax in PantallasKnijicoTab');
