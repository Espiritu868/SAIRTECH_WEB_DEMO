const fs = require('fs');
let file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace('</div>                  {formData.tipo_seguridad === "Patrón Visual" && (', 
  '</div>\n                  )}\n\n                  {formData.tipo_seguridad === "Patrón Visual" && (');

content = content.replace('<div className="flex justify-between w-full max-w-[140px] mt-4">ull max-w-[140px] mt-2">',
  '<div className="flex justify-between w-full max-w-[140px] mt-4">');

fs.writeFileSync(file, content);
console.log('Fixed syntax errors');
