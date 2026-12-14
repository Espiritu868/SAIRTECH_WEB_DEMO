"use client";
import React, { useState } from "react";
import Link from "next/link";
import PinAuthModal from "@/components/ui/PinAuthModal";
import InstallPWA from "@/components/InstallPWA";
import Image from "next/image";
import { useStore } from "@/context/StoreContext";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, ShoppingCart, Wrench, Package, Users, 
  Truck, History, FileText, UserCog, DatabaseBackup, Bug, ChevronDown, ChevronRight, Settings, Building2, Wallet,
  CreditCard, Printer, BarChart3
} from "lucide-react";

export default function Sidebar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [openSections, setOpenSections] = useState<{ [key: string]: boolean }>({
    admin: false,
    historial: false
  });
  const { activeStoreId, boundStoreName } = useStore();
  const pathname = usePathname();

  const toggleSection = (section: string) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const mainItems = [
    { name: "Panel Principal", path: "/", icon: <LayoutDashboard size={20} /> },
    { name: "Punto de Venta", path: "/pos", icon: <ShoppingCart size={20} /> },
    { name: "Taller / Órdenes", path: "/taller", icon: <Wrench size={20} /> },
    { name: "Inventario", path: "/inventario", icon: <Package size={20} /> },
    { name: "Pedidos a Proveedor", path: "/inventario/pedidos", icon: <ShoppingCart size={20} /> },
    { name: "Clientes", path: "/clientes", icon: <Users size={20} /> },
    { name: "Proveedores", path: "/proveedores", icon: <Truck size={20} /> },
    { name: "Control de Caja", path: "/caja", icon: <Wallet size={20} /> },
    { name: "Cuentas x Cobrar", path: "/prestamos", icon: <CreditCard size={20} /> },
  ];

  if (pathname === '/login') return null;

  return (
    <>
      {/* Botón flotante para móvil (se visualiza sobre el Header sticky) */}
      <button 
        className="md:hidden fixed top-11 left-5 z-50 p-2 bg-[var(--surface)] backdrop-blur-md border border-[var(--surface-border)] rounded-xl text-foreground shadow-lg shadow-black/20 print:hidden no-print"
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      >
        {isMobileMenuOpen ? "✖" : "☰"}
      </button>

      {/* Sidebar Desktop y Mobile */}
      
      {/* Backdrop for mobile */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 z-30 bg-black/50 md:hidden print:hidden no-print"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
      
      <div className={`fixed top-7 bottom-0 left-0 z-40 w-64 glass-panel transform transition-transform duration-300 ease-in-out md:translate-x-0 ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"} flex flex-col print:hidden no-print`}>
        
        {/* Logo / Título */}
        <div className="h-24 flex flex-col items-center justify-center border-b border-[var(--surface-border)] mt-4 mb-2 px-4">
          <div className="relative w-40 h-10 mb-2">
            <Image src="/orion.png" alt="OrionSys Logo" fill className="object-contain drop-shadow-md" />
          </div>
          <h1 className="text-xs font-bold text-gradient tracking-widest uppercase">POS System</h1>
        </div>

        {/* Alerta de Tienda */}
        <div className="p-4">
          <div className="p-3 bg-[var(--primary-glow)] rounded-lg text-sm text-foreground border border-primary/30">
            <span className="block text-xs uppercase opacity-70">Operando en:</span>
            <span className="font-semibold">
              {boundStoreName || (activeStoreId ? `Sucursal #${activeStoreId}` : "Cargando...")}
            </span>
          </div>
        </div>

        {/* Navegación */}
        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto custom-scrollbar">
          
          <div className="text-xs font-bold text-foreground-muted uppercase tracking-wider mb-2 mt-2 px-2">General</div>
          {mainItems.map((item) => (
            <Link 
              key={item.path} 
              href={item.path}
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2.5 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group"
            >
              <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors">{item.icon}</span>
              <span className="font-medium text-sm">{item.name}</span>
            </Link>
          ))}

          {/* Sección Historial */}
          <div className="mt-6">
            <button 
              onClick={() => toggleSection('historial')}
              className="w-full flex items-center justify-between px-2 mb-2 text-xs font-bold text-foreground-muted uppercase tracking-wider hover:text-foreground transition-colors"
            >
              <span>Historiales</span>
              {openSections.historial ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {openSections.historial && (
              <div className="space-y-1 pl-2 border-l border-[var(--surface-border)] ml-3">
                <Link href="/historial/equipos" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                  <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><History size={18} /></span>
                  <span className="font-medium text-sm">Equipos</span>
                </Link>
                <Link href="/historial/recibos" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                  <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><FileText size={18} /></span>
                  <span className="font-medium text-sm">Recibos</span>
                </Link>
                <Link href="/historial/garantias" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                  <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><FileText size={18} /></span>
                  <span className="font-medium text-sm">Pólizas/Garantías</span>
                </Link>
              </div>
            )}
          </div>

          {/* Sección Administración */}
          <div className="mt-4">
            <button 
              onClick={() => toggleSection('admin')}
              className="w-full flex items-center justify-between px-2 mb-2 text-xs font-bold text-foreground-muted uppercase tracking-wider hover:text-foreground transition-colors"
            >
              <span>Administración</span>
              {openSections.admin ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {openSections.admin && (
              <div className="space-y-1 pl-2 border-l border-[var(--surface-border)] ml-3">
                  <Link href="/admin/reportes" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                    <span className="text-[var(--foreground-muted)] group-hover:text-blue-500 transition-colors"><BarChart3 size={18} /></span>
                    <span className="font-medium text-sm">Estadísticas y Reportes</span>
                  </Link>
                  <Link href="/admin/empresa" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                    <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><Building2 size={18} /></span>
                    <span className="font-medium text-sm">Empresa</span>
                  </Link>
                  <Link href="/admin/impresiones" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                    <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><Printer size={18} /></span>
                    <span className="font-medium text-sm">Impresiones</span>
                  </Link>
                <Link href="/admin/usuarios" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                  <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><UserCog size={18} /></span>
                  <span className="font-medium text-sm">Usuarios</span>
                </Link>
                <Link href="/admin/backups" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-[var(--surface-border)] transition-colors group">
                  <span className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition-colors"><DatabaseBackup size={18} /></span>
                  <span className="font-medium text-sm">Respaldos BD</span>
                </Link>
                <Link href="/admin/logs" onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center space-x-3 px-4 py-2 rounded-lg text-foreground hover:bg-red-500/20 transition-colors group">
                  <span className="text-red-400 group-hover:text-red-300 transition-colors"><Bug size={18} /></span>
                  <span className="font-medium text-sm text-red-200">Log de Errores</span>
                </Link>
              </div>
            )}
          </div>

        </nav>

        {/* Footer Sidebar con Logo Orion */}
        <div className="p-4 border-t border-[var(--surface-border)] flex flex-col items-center">
          <InstallPWA />
          <div className="relative w-16 h-8 mb-2 opacity-50 hover:opacity-100 transition-opacity mt-2">
            <Image src="/orion.png" alt="Orion Watermark" fill className="object-contain grayscale contrast-200 brightness-200" />
          </div>
          <span className="text-xs text-[var(--foreground-muted)]">SairTech OS v2.0</span>
        </div>
      </div>
    </>
  );
}
