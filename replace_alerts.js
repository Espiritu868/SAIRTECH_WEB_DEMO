const fs = require('fs'); 
const file = 'c:/SAIRTECH_SYSTEM_WEB/sairtech-web/src/app/pos/POSClient.tsx'; 
let content = fs.readFileSync(file, 'utf8'); 
content = content.replace(/alert\(/g, 'showToast('); 
fs.writeFileSync(file, content); 
console.log('Done');
