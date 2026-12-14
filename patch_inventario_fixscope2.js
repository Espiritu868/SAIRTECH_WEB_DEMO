const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

const block = `
  const [debouncedPrices, setDebouncedPrices] = useState({ compra: "", venta: "", tecnico: "" });
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPrices({
        compra: formData.precio_compra,
        venta: formData.precio_venta,
        tecnico: formData.precio_tecnico
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [formData.precio_compra, formData.precio_venta, formData.precio_tecnico]);
  
  const showVentaError = debouncedPrices.venta.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.venta);
  const showTecnicoError = formData.aplica_precio_tecnico && debouncedPrices.tecnico.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.tecnico);
`;

content = content.replace(block, '');

// Insert it at a SAFE location inside the component.
// Right before loadData
content = content.replace(
  '  const loadData = async () => {',
  block + '\n  const loadData = async () => {'
);

fs.writeFileSync(file, content);
console.log('Fixed scope again');
