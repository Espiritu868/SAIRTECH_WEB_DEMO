const fs = require('fs');
let c = fs.readFileSync('src/app/pos/POSClient.tsx', 'utf8');

// Part 1: Remove `!linkedOrder._manualEdit` from useEffect
c = c.replace('if (linkedOrder && !linkedOrder._manualEdit) {', 'if (linkedOrder) {');

// Part 2: Update `updateCartPrice` to not use _manualEdit and to update linkedOrder.costo
const updateCartPriceRegex = /const updateCartPrice = \(id_cart: string, newPrice: string\) => {[\s\S]*?};/g;

const newUpdateCartPrice = `const updateCartPrice = (id_cart: string, newPrice: string) => {
    // Check if modifying taller item
    setCart(prev => {
      const item = prev.find(i => i.id_cart === id_cart);
      const numVal = parseFloat(newPrice);
      const validNum = isNaN(numVal) ? 0 : numVal;
      
      if (item?.type === 'service' && item.nombre.includes('[TALLER]') && linkedOrder) {
        const totalInsumosCost = prev.filter(i => i.es_insumo).reduce((sum, it) => sum + (it.costo || 0) * it.cantidad, 0);
        setLinkedOrder(current => current ? { ...current, costo: validNum + totalInsumosCost } : null);
      }
      return prev.map(item => {
        if (item.id_cart === id_cart) {
          return { ...item, precio_final: newPrice, subtotal: validNum * item.cantidad };
        }
        return item;
      });
    });
  };`;

c = c.replace(updateCartPriceRegex, newUpdateCartPrice);
fs.writeFileSync('src/app/pos/POSClient.tsx', c);
console.log("Patched POSClient.tsx successfully");
