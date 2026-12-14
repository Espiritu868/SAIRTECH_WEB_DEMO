const fs = require('fs');
const file = 'src/app/inventario/actions.ts';

// Read as buffer to handle mixed encodings
const buf = fs.readFileSync(file);

// Try to decode as utf8, if it fails, maybe replace invalid chars
// Actually, it's easier to just strip non-ascii or let javascript's utf8 decoder replace them with replacement character ()
const str = buf.toString('utf8');
const cleanStr = str.replace(/\ufffd/g, '');

fs.writeFileSync(file, cleanStr, 'utf8');
console.log('Fixed encoding');
