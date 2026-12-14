const fs = require('fs');
const path = require('path');

const files = [
  'src/app/clientes/ClientesClient.tsx',
  'src/app/inventario/InventarioClient.tsx',
  'src/app/inventario/PantallasKnijicoTab.tsx',
  'src/app/pos/page.tsx',
];

const replacements = [
  [/bg-slate-900\/50/g, 'bg-background/50'],
  [/bg-slate-900\/80/g, 'bg-background/80'],
  [/bg-slate-900/g, 'bg-background'],
  [/bg-slate-800\/20/g, 'bg-surface/20'],
  [/bg-slate-800\/40/g, 'bg-surface/40'],
  [/bg-slate-800\/50/g, 'bg-surface/50'],
  [/bg-slate-800\/80/g, 'bg-[var(--surface-border)]'],
  [/bg-slate-800\/90/g, 'bg-surface/90'],
  [/bg-slate-800/g, 'bg-surface'],
  [/bg-slate-700/g, 'bg-[var(--surface-border)]'],
  
  [/border-slate-800\/50/g, 'border-surface-border'],
  [/border-slate-800/g, 'border-surface-border'],
  [/border-slate-700\/50/g, 'border-surface-border'],
  [/border-slate-700/g, 'border-surface-border'],

  [/text-slate-100/g, 'text-foreground'],
  [/text-slate-200/g, 'text-foreground'],
  [/text-slate-300/g, 'text-foreground-muted'],
  [/text-slate-400/g, 'text-foreground-muted'],
  [/text-slate-500/g, 'text-foreground-muted'],
  [/text-white/g, 'text-foreground'], // This could affect some buttons, but mostly it's correct for foreground

  [/shadow-slate-600\/50/g, 'shadow-[var(--surface-border)]'],
  [/bg-slate-600/g, 'bg-[var(--surface-border)]'],
  [/bg-slate-500/g, 'bg-[var(--surface-border)]'],
  
  [/bg-red-600/g, 'bg-rose-500'],
  [/shadow-red-600\/50/g, 'shadow-rose-500/50'],
  [/bg-red-500/g, 'bg-rose-400'],
  [/shadow-red-500\/50/g, 'shadow-rose-400/50'],
];

files.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (!fs.existsSync(filePath)) return;
  
  let content = fs.readFileSync(filePath, 'utf8');
  
  replacements.forEach(([regex, replacement]) => {
    content = content.replace(regex, replacement);
  });
  
  fs.writeFileSync(filePath, content);
  console.log('Updated ' + file);
});
