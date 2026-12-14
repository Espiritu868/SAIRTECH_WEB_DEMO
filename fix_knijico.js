const fs = require('fs');
const path = require('path');

const file = 'src/app/inventario/PantallasKnijicoTab.tsx';

let content = fs.readFileSync(path.join(__dirname, file), 'utf8');

const replacements = [
  // Banner background
  [/bg-orange-950\/20/g, 'bg-orange-50 dark:bg-orange-950/20'],
  [/bg-orange-500\/20/g, 'bg-orange-100 dark:bg-orange-500/20'],
  
  // Banner borders
  [/border-orange-500\/20/g, 'border-orange-200 dark:border-orange-500/20'],
  [/border-orange-500\/30/g, 'border-orange-300 dark:border-orange-500/30'],
  
  // Orange text
  [/(?<!hover:)text-orange-400/g, 'text-orange-600 dark:text-orange-400'],
  
  // Modals backgrounds and borders
  [/bg-black\/60/g, 'bg-black/60'], // keep backdrop
  [/bg-black\/40/g, 'bg-background dark:bg-black/40'],
  [/bg-black\/50/g, 'bg-background dark:bg-black/50'],
  
  // Text colors inside table (P. Cliente etc)
  [/text-gray-400/g, 'text-foreground-muted'],
  [/text-gray-500/g, 'text-foreground-muted'],
];

replacements.forEach(([regex, replacement]) => {
  content = content.replace(regex, replacement);
});

fs.writeFileSync(path.join(__dirname, file), content);
console.log('Fixed PantallasKnijicoTab');
