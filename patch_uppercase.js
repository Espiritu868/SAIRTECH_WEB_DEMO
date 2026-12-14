const fs = require('fs');

// Patch ClientesClient.tsx
let f1 = 'src/app/clientes/ClientesClient.tsx';
let c1 = fs.readFileSync(f1, 'utf8');

c1 = c1.replace(
  'onChange={e => setFormData({...formData, nombre: e.target.value})}',
  'onChange={e => setFormData({...formData, nombre: e.target.value.toUpperCase()})}'
);
c1 = c1.replace(
  'onChange={e => setFormData({...formData, apellido: e.target.value})}',
  'onChange={e => setFormData({...formData, apellido: e.target.value.toUpperCase()})}'
);
c1 = c1.replace(
  'onChange={e => setFormData({...formData, correo: e.target.value})}',
  'onChange={e => setFormData({...formData, correo: e.target.value.toUpperCase()})}'
);

fs.writeFileSync(f1, c1);
console.log('Patched ClientesClient.tsx');

// Patch IngresoClient.tsx
let f2 = 'src/app/taller/ingreso/IngresoClient.tsx';
let c2 = fs.readFileSync(f2, 'utf8');

c2 = c2.replace(
  'onChange={e => setFormData({...formData, modelo: e.target.value})}',
  'onChange={e => setFormData({...formData, modelo: e.target.value.toUpperCase()})}'
);
c2 = c2.replace(
  'onChange={e => setFormData({...formData, imei_serie: e.target.value})}',
  'onChange={e => setFormData({...formData, imei_serie: e.target.value.toUpperCase()})}'
);
c2 = c2.replace(
  'onChange={e => setFormData({...formData, problema_reportado: e.target.value})}',
  'onChange={e => setFormData({...formData, problema_reportado: e.target.value.toUpperCase()})}'
);
c2 = c2.replace(
  'onChange={e => setFormData({...formData, trabajo_realizado: e.target.value})}',
  'onChange={e => setFormData({...formData, trabajo_realizado: e.target.value.toUpperCase()})}'
);
c2 = c2.replace(
  'onChange={e => setFormData({...formData, clave_texto: e.target.value})}',
  'onChange={e => setFormData({...formData, clave_texto: e.target.value.toUpperCase()})}'
);
c2 = c2.replace(
  'onChange={e => setNewClientData({...newClientData, nombre: e.target.value})}',
  'onChange={e => setNewClientData({...newClientData, nombre: e.target.value.toUpperCase()})}'
);
c2 = c2.replace(
  'onChange={e => setNewItemName(e.target.value)}',
  'onChange={e => setNewItemName(e.target.value.toUpperCase())}'
);
// search client
c2 = c2.replace(
  'const q = e.target.value;',
  'const q = e.target.value.toUpperCase();'
);

fs.writeFileSync(f2, c2);
console.log('Patched IngresoClient.tsx');
