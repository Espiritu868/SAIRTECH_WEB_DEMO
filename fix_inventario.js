const fs = require('fs');
const path = require('path');

const files = [
  'src/app/inventario/InventarioClient.tsx',
  'src/app/inventario/PantallasKnijicoTab.tsx',
];

const replacements = [
  // Fondos de input y tablas
  [/(?<!backdrop-blur-sm.*?)bg-black\/(20|30|40|50)/g, 'bg-background dark:bg-black/$1'],
  
  // Bordes y textos grises hardcodeados
  [/border-gray-[67]00/g, 'border-[var(--surface-border)]'],
  [/text-gray-[3456]00/g, 'text-foreground-muted'],
  [/hover:bg-gray-800/g, 'hover:bg-[var(--surface-border)]'],

  // Colores Emerald (Tablas de inventario, botones de subir foto)
  [/bg-emerald-900\/10/g, 'bg-emerald-50 dark:bg-emerald-900/10'],
  [/bg-emerald-900\/20/g, 'bg-emerald-50 dark:bg-emerald-900/20'],
  [/border-emerald-900\/50/g, 'border-emerald-200 dark:border-emerald-900/50'],
  [/border-emerald-500\/30/g, 'border-emerald-300 dark:border-emerald-500/30'],
  [/(?<!hover:)text-emerald-400/g, 'text-emerald-600 dark:text-emerald-400'],
  [/(?<!hover:)text-emerald-500/g, 'text-emerald-600 dark:text-emerald-500'],
  
  // Knijico tab hardcoded background
  [/bg-\[\#0f172a\]/g, 'bg-background'],
];

files.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (!fs.existsSync(filePath)) return;
  
  let content = fs.readFileSync(filePath, 'utf8');
  
  replacements.forEach(([regex, replacement]) => {
    content = content.replace(regex, replacement);
  });
  
  fs.writeFileSync(filePath, content);
  console.log('Fixed ' + file);
});
