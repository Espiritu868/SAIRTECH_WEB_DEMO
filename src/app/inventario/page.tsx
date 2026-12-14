import { getCategorias, getProveedores } from "./actions";
import InventarioClient from "./InventarioClient";

export const dynamic = 'force-dynamic';

export default async function InventarioPage() {
  const [categoriasRes, proveedoresRes] = await Promise.all([
    getCategorias(),
    getProveedores()
  ]);

  return (
    <InventarioClient 
      categorias={categoriasRes.success ? categoriasRes.data : []}
      proveedores={proveedoresRes.success ? proveedoresRes.data : []}
    />
  );
}
