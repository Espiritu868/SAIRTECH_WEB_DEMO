import ProveedoresClient from "./ProveedoresClient";

export default function ProveedoresPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-white mb-2">Directorio de Proveedores</h1>
        <p className="text-[var(--foreground-muted)]">Gestiona la información de tus suplidores de repuestos e inventario.</p>
      </div>
      <ProveedoresClient />
    </div>
  );
}
