const fs = require('fs');

// Fix actions.ts
let fActions = 'src/app/taller/ingreso/actions.ts';
let cActions = fs.readFileSync(fActions, 'utf8');
cActions = cActions.replace('import prisma from "@/lib/prisma";', 'import { prisma } from "@/lib/prisma";');
cActions = cActions.replace('prisma.(async (tx) => {', 'prisma.(async (tx: any) => {');
fs.writeFileSync(fActions, cActions);
console.log('Fixed actions.ts');

// Fix IngresoClient.tsx
let fClient = 'src/app/taller/ingreso/IngresoClient.tsx';
let cClient = fs.readFileSync(fClient, 'utf8');
cClient = cClient.replace('const { currentStore } = useStore();', 'const { activeStoreId } = useStore();');
cClient = cClient.replace('if (!currentStore) return alert("Error: No hay tienda seleccionada");', 'if (!activeStoreId) return alert("Error: No hay tienda seleccionada");');
cClient = cClient.replace('const res = await guardarIngreso(dataToSave, currentStore.id, 1);', 'const res = await guardarIngreso(dataToSave, activeStoreId, 1);');
fs.writeFileSync(fClient, cClient);
console.log('Fixed IngresoClient.tsx');
