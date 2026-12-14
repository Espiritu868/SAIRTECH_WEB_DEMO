import React from "react";
import EmpresaClient from "./EmpresaClient";
import { getTiendas } from "./actions";

export const metadata = {
  title: "Administración de Empresa - SairTech OS",
  description: "Gestión de sucursales e información empresarial",
};

import RoleBlocker from "@/components/ui/RoleBlocker";

export default async function EmpresaPage() {
  const { success, data: tiendas, error } = await getTiendas();

  if (!success) {
    return (
      <div className="p-8">
        <div className="bg-red-500/10 text-red-500 border border-red-500/20 p-4 rounded-xl">
          Error al cargar las sucursales: {error}
        </div>
      </div>
    );
  }

  return (
    <RoleBlocker requiredPermission="ver_empresa" moduleName="Configuración de Empresa">
      <EmpresaClient initialTiendas={tiendas || []} />
    </RoleBlocker>
  );
}
