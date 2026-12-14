const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// Insert debouncedPrices state and effect after formData
const stateToInsert = `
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

content = content.replace(
  '  // Action Menu State',
  stateToInsert + '\n  // Action Menu State'
);

// Replace precio_venta input class
content = content.replace(
  '${formData.precio_venta.length > 0 && Number(formData.precio_compra) > Number(formData.precio_venta) ? \'border-red-500 focus:border-red-500\' : \'border-[var(--surface-border)] focus:border-emerald-500\'}',
  '${showVentaError ? \'border-red-500 focus:border-red-500\' : \'border-[var(--surface-border)] focus:border-emerald-500\'}'
);

// Replace precio_venta error message condition
content = content.replace(
  '{(formData.precio_venta.length > 0 && Number(formData.precio_compra) > Number(formData.precio_venta)) && (',
  '{showVentaError && ('
);

// Add error message to precio_tecnico
content = content.replace(
  'placeholder="Valor Mayorista (L.)..."\n                      className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"\n                    />\n                  </div>',
  'placeholder="Valor Mayorista (L.)..."\n                      className={`w-full bg-white dark:bg-black/30 border rounded-lg px-4 py-2 text-foreground focus:outline-none ${showTecnicoError ? \'border-red-500 focus:border-red-500\' : \'border-[var(--surface-border)] focus:border-emerald-500\'}`}\n                    />\n                    {showTecnicoError && <p className="text-red-400 text-xs mt-1">Error: Menor a compra.</p>}\n                  </div>'
);

// Add validation to handleSaveProduct for precio_tecnico
content = content.replace(
  'if (Number(formData.precio_compra) > Number(formData.precio_venta)) {\n      setErrorMsg("El precio de venta no puede ser menor al precio de compra.");\n      return;\n    }',
  'if (Number(formData.precio_compra) > Number(formData.precio_venta)) {\n      setErrorMsg("El precio de venta no puede ser menor al precio de compra.");\n      return;\n    }\n    if (formData.aplica_precio_tecnico && Number(formData.precio_compra) > Number(formData.precio_tecnico)) {\n      setErrorMsg("El precio mayorista no puede ser menor al precio de compra.");\n      return;\n    }'
);

fs.writeFileSync(file, content);
console.log('Fixed debounce in inventario client');
