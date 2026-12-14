const fs = require('fs');
let file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// The issue is:
// </div>                  {formData.tipo_seguridad === "PatrA3n Visual" && (
content = content.replace(/<\/div>\s*\{formData\.tipo_seguridad === "Patr[^\"]+" && \(/g, 
  '</div>\n                  )}\n\n                  {formData.tipo_seguridad === "Patrón Visual" && (');

fs.writeFileSync(file, content);
console.log('Fixed syntax errors');
