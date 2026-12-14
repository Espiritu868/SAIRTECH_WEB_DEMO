import React from "react";
import PedidosClient from "./PedidosClient";
import { getSugerenciasPedido } from "./actions";

export const metadata = {
  title: "Pedidos a Proveedor | SairTech OS",
  description: "Gestión automatizada de pedidos a proveedores basada en stock y kardex.",
};

export default async function PedidosPage() {
  return (
    <div className="w-full">
      <PedidosClient />
    </div>
  );
}
