const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// Find the useMemo block in JSX
const startTag = '{useMemo(() => (';
const tableStart = '<table className="w-full text-left border-collapse">';
const tableEnd = '</table>';
const endTag = '), [filteredInventario, activeMenuId])}';

const jsxStart = content.indexOf(startTag);
if (jsxStart !== -1) {
  const jsxEnd = content.indexOf(endTag, jsxStart) + endTag.length;
  
  // Extract just the table
  const tableStartIndex = content.indexOf(tableStart, jsxStart);
  const tableEndIndex = content.indexOf(tableEnd, tableStartIndex) + tableEnd.length;
  
  const tableContent = content.substring(tableStartIndex, tableEndIndex);
  
  // Replace the whole useMemo block in JSX with {renderedTable}
  content = content.substring(0, jsxStart) + '{renderedTable}' + content.substring(jsxEnd);
  
  // Insert the useMemo hook at the top level, right before the return statement
  const returnIndex = content.lastIndexOf('return (');
  
  const hookContent = `
  const renderedTable = useMemo(() => (
    ${tableContent}
  ), [filteredInventario, activeMenuId]);
  
  `;
  
  content = content.substring(0, returnIndex) + hookContent + content.substring(returnIndex);
  
  fs.writeFileSync(file, content);
  console.log('Fixed useMemo hook location');
} else {
  console.log('useMemo block not found in JSX');
}
