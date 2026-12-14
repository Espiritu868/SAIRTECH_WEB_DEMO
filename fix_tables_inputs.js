const fs = require('fs');
const path = require('path');

const invFile = path.join(__dirname, 'src/app/inventario/InventarioClient.tsx');
let inv = fs.readFileSync(invFile, 'utf8');

// 1. Inputs y Combobox: blancos en modo claro, negros en modo oscuro. Bordes ms limpios.
inv = inv.replace(/bg-background (dark:bg-black\/\d+)/g, 'bg-white $1');
// Para inputs que an tengan bg-black/40 (sin dark:)
inv = inv.replace(/(?<!dark:)bg-black\/(20|30|40|50)/g, 'bg-white dark:bg-black/$1');

// 2. Botones de "Crear Producto" y "Firmar" que tienen texto oscuro sobre verde
inv = inv.replace(/bg-emerald-600(.*?)text-foreground/g, 'bg-emerald-600$1text-white');

// 3. Tabla de Inventario Estndar (Hacerla como la de Knijico)
inv = inv.replace(/border-emerald-200 dark:border-emerald-900\/50 bg-emerald-50 dark:bg-emerald-900\/10/g, 'border-[var(--surface-border)] bg-white dark:bg-black/40');
// Cabeceras de tabla estndar a azul (como pidi el usuario)
inv = inv.replace(/text-emerald-600 dark:text-emerald-400/g, 'text-blue-600 dark:text-blue-400');

// (opcional) Si hay algn thead o div del kardex con emerald:
inv = inv.replace(/bg-emerald-50 dark:bg-emerald-900\/20/g, 'bg-white dark:bg-black/40');

fs.writeFileSync(invFile, inv);


const knijicoFile = path.join(__dirname, 'src/app/inventario/PantallasKnijicoTab.tsx');
let knijico = fs.readFileSync(knijicoFile, 'utf8');

// 1. Inputs y Combobox blancos
knijico = knijico.replace(/bg-background (dark:bg-black\/\d+)/g, 'bg-white $1');
knijico = knijico.replace(/(?<!dark:)bg-black\/(20|30|40|50)/g, 'bg-white dark:bg-black/$1');

// 2. Cabeceras de la tabla Knijico (Donde dice MODELO CAJA) a Azul
// En knijico los th tienen `text-foreground-muted`
knijico = knijico.replace(/<th className="p-4 text-foreground-muted/g, '<th className="p-4 text-blue-600 dark:text-blue-400');

// Tambin haba unos botones con texto blanco sobre hover
knijico = knijico.replace(/hover:text-foreground(.*?)\>Cancelar/g, 'hover:text-white$1>Cancelar');

fs.writeFileSync(knijicoFile, knijico);

console.log('Fixed tables and inputs to solid white / blue headers');
