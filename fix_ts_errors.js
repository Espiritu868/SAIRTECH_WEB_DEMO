const fs = require('fs');

// Fix actions.ts
let actionsFile = 'src/app/taller/ingreso/actions.ts';
let actions = fs.readFileSync(actionsFile, 'utf8');
actions = actions.replace('eliminado: false,', 'estado: "Activo",');
fs.writeFileSync(actionsFile, actions);

// Fix IngresoClient.tsx
let clientFile = 'src/app/taller/ingreso/IngresoClient.tsx';
let client = fs.readFileSync(clientFile, 'utf8');
client = client.replace('numero_identidad: string;', 'numero_identidad: string | null;');
client = client.replace('telefono: string;', 'telefono: string | null;');
client = client.replace('if (!currentStore) return alert();', 'if (!activeStoreId) return alert("Error");');
client = client.replace('guardarIngreso(dataToSave, activeStoreId, 1)', 'guardarIngreso(dataToSave, activeStoreId as number, 1)');
client = client.replace('res.data.id_tipo', 'res.data!.id_tipo');
client = client.replace('res.data.id_marca', 'res.data!.id_marca');
client = client.replace('imprimirTicket(res.data.orden, res.data.equipo, selectedClient)', 'imprimirTicket(res.data!.orden, res.data!.equipo, selectedClient)');
fs.writeFileSync(clientFile, client);

console.log('Fixed TS Errors');
