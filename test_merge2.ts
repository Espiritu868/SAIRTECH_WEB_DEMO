import { mergeProductosIntoVariant } from "./src/app/inventario/actions";
mergeProductosIntoVariant(974, [29, 920]).then(res => {
  console.log("RESULT:", res);
  process.exit(0);
}).catch(e => {
  console.error("ERROR:", e);
  process.exit(1);
});
