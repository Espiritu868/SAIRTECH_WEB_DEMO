import { mergeProductosIntoVariant } from "./src/app/inventario/actions";
mergeProductosIntoVariant(684, [414]).then(res => {
  console.log("RESULT:", res);
  process.exit(0);
}).catch(e => {
  console.error("ERROR:", e);
  process.exit(1);
});
