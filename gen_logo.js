const fs = require('fs');
const img = fs.readFileSync('public/logo.png');
const base64 = 'data:image/png;base64,' + img.toString('base64');
fs.writeFileSync('src/lib/LogoBase64.ts', 'export const SAIRTECH_LOGO_BASE64 = "' + base64 + '";\n');
console.log('Done');
