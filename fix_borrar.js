const fs = require('fs');
const file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'const resetPattern = () => setFormData({ ...formData, patron: [] });',
  'const resetPattern = () => setFormData(prev => ({ ...prev, patron: [] }));'
);

fs.writeFileSync(file, content);
console.log('Fixed resetPattern');
