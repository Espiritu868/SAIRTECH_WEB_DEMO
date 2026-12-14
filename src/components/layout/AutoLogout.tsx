"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";

export default function AutoLogout() {
  const router = useRouter();
  const pathname = usePathname();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 15 minutos de inactividad
  const INACTIVITY_LIMIT = 15 * 60 * 1000;

  useEffect(() => {
    // Si estamos en la página de login, no es necesario hacer logout automático
    if (pathname === '/login') return;

    const logout = async () => {
      try {
        await fetch('/api/auth/logout', { method: 'POST' });
        // Redirigimos a login con un parámetro para mostrar el mensaje de expiración
        router.push('/login?expired=true');
      } catch (error) {
        console.error("Auto-logout falló:", error);
      }
    };

    const resetTimer = () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(logout, INACTIVITY_LIMIT);
    };

    // Escuchamos eventos de interacción estándar del usuario
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    
    events.forEach(event => document.addEventListener(event, resetTimer));
    resetTimer(); // Iniciar el timer la primera vez

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      events.forEach(event => document.removeEventListener(event, resetTimer));
    };
  }, [pathname, router]);

  // Este componente no renderiza nada visualmente
  return null;
}
