const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

const targetBtn = '<button className="flex items-center px-4 py-3 text-sm text-red-400 hover:bg-rose-400/10 w-full text-left transition-colors border-t border-gray-800">\n                              <Trash2 size={16} className="mr-3"/> Eliminar\n                            </button>';
const replacementBtn = '<button onClick={() => handleDeleteProducto(item.id_producto)} className="flex items-center px-4 py-3 text-sm text-red-400 hover:bg-rose-400/10 w-full text-left transition-colors border-t border-gray-800">\n                              <Trash2 size={16} className="mr-3"/> Eliminar\n                            </button>';

content = content.replace(targetBtn, replacementBtn);

const deleteFunc = `
  const handleDeleteProducto = async (id: number) => {
    if (confirm("¿Estás seguro de que deseas eliminar este producto?")) {
      const res = await eliminarProducto(id);
      if (res.success) {
        setInventario(inventario.filter(i => i.id_producto !== id));
        setActiveMenuId(null);
      } else {
        alert(res.error);
      }
    }
  };
`;

content = content.replace(
  'const loadData = async () => {',
  deleteFunc + '\n  const loadData = async () => {'
);

fs.writeFileSync(file, content);
console.log('Patched Delete Product');
