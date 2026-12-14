"use client";
import React from "react";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import Header from "./Header";
import AuthBlocker from "./AuthBlocker";
import AutoLogout from "./AutoLogout";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === '/login' || pathname.startsWith('/verificar-garantia') || pathname.startsWith('/escaner-movil') || pathname.startsWith('/mobile-camera')) {
    return (
      <main className="min-h-screen w-full bg-[var(--background)]">
        {children}
      </main>
    );
  }

  return (
    <div className="min-h-screen flex print:block print:min-h-0">
      <AutoLogout />
      {/* Sidebar (Navegación Izquierda) */}
      <Sidebar />
      
      {/* Contenedor Principal (Header + Contenido) */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0 print:block print:min-h-0">
        <Header />
        
        <main className="flex-1 p-4 md:p-8 md:ml-64 overflow-y-auto overflow-x-hidden print:p-0 print:m-0 print:ml-0 print:overflow-visible">
          <div className="max-w-7xl mx-auto w-full print:max-w-none print:m-0 print:p-0">
            <AuthBlocker>
              {children}
            </AuthBlocker>
          </div>
        </main>
      </div>
    </div>
  );
}
