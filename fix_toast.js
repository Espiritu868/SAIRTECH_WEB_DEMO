const fs = require('fs');
let f = 'src/app/taller/ingreso/IngresoClient.tsx';
let c = fs.readFileSync(f, 'utf8');
c = c.replace('import toast from "react-hot-toast";', '');
c = c.replace(/return toast\.error\((.*?)\)/g, 'return alert()');
c = c.replace(/toast\.error\((.*?)\)/g, 'alert()');
c = c.replace(/toast\.success\((.*?)\)/g, 'alert()');
fs.writeFileSync(f, c);
console.log('Fixed toast error');
