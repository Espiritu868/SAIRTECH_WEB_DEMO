const fs = require('fs');
let c = fs.readFileSync('src/app/pos/POSClient.tsx', 'utf8');

const target = `<button onClick={() => setIsClientSearchOpen(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>`;

const replacement = `<div className="flex gap-2">
                  <a href="/clientes" target="_blank" className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors font-bold text-sm flex items-center gap-1">
                    <User size={16} /> Nuevo Cliente
                  </a>
                  <button onClick={() => setIsClientSearchOpen(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-foreground rounded-lg transition-colors font-medium">Cerrar</button>
                </div>`;

c = c.replace(target, replacement);
fs.writeFileSync('src/app/pos/POSClient.tsx', c);
console.log("Patched successfully");
