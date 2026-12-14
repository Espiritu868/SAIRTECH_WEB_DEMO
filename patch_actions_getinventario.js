const fs = require('fs');
const file = 'src/app/inventario/actions.ts';
let content = fs.readFileSync(file, 'utf8');

const targetStr = \
      categoria: inv.Producto.Categoria?.nombre_categoria || 'Sin Categoría',\;

const replacement = \
      categoria: inv.Producto.Categoria?.nombre_categoria || 'Sin Categoría',
      id_categoria: inv.Producto.id_categoria,
      id_proveedor: inv.Producto.id_proveedor,
      id_ubicacion: inv.id_ubicacion,
      stock_inicial: inv.stock,
      imagen_2: inv.Producto.imagen_2 || '',
      imagen_3: inv.Producto.imagen_3 || '',
      imagen_4: inv.Producto.imagen_4 || '',\;

content = content.replace(targetStr, replacement);
fs.writeFileSync(file, content);
console.log('Patched getInventario');
