const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// Ensure useMemo is imported
if (!content.includes('useMemo')) {
  content = content.replace('useState, useEffect', 'useState, useEffect, useMemo');
}

// Replace the table with useMemo
const startTag = '<table className="w-full text-left border-collapse">';
const endTag = '</table>';

const startIndex = content.indexOf(startTag);
const endIndex = content.indexOf(endTag, startIndex) + endTag.length;

const tableJsx = content.substring(startIndex, endIndex);

const memoBlock = `
          {useMemo(() => (
            ${tableJsx}
          ), [filteredInventario, activeMenuId])}
`;

content = content.substring(0, startIndex) + memoBlock.trim() + content.substring(endIndex);

fs.writeFileSync(file, content);
console.log('Optimized table with useMemo');
