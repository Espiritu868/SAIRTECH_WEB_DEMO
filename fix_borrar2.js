const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'onChange={(patron) => setFormData({...formData, patron})}',
  'onChange={(patron) => setFormData(prev => ({...prev, patron}))}'
);

fs.writeFileSync(file, content);
console.log('Fixed onChange functional update');
