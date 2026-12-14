import React, { Suspense } from "react";
import EscanerMovilClient from "./EscanerMovilClient";

export const metadata = {
  title: "Escáner Móvil de Auditoría | SairTech",
};

export default function EscanerMovilPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm font-bold text-slate-300">Iniciando cámara de auditoría...</p>
        </div>
      }
    >
      <EscanerMovilClient />
    </Suspense>
  );
}
