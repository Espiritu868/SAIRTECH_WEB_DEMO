"use client";
import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";

export default function InstallPWA() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Detect if device is iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    // Detect if already installed/running in standalone mode
    if (window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone === true) {
      setIsStandalone(true);
    }

    // Capture the install prompt for Android/Chrome
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      if (isIOS) {
        alert("Para instalar en iPhone:\n\n1. Toca el botón de Compartir (el cuadro con la flecha hacia arriba) en la parte inferior de Safari.\n2. Desliza hacia abajo y selecciona 'Agregar a Inicio'.");
      } else {
        alert("Chrome todavía está evaluando la aplicación o ya está instalada. \n\nSi no funciona, intenta borrar el caché de esta página en la configuración de Chrome, o presiona el botón 'Instalar' desde los 3 puntitos.");
      }
      return;
    }

    // Show the prompt
    deferredPrompt.prompt();

    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === "accepted") {
      console.log("User accepted the install prompt");
    } else {
      console.log("User dismissed the install prompt");
    }
    
    // Clear the prompt variable, it can only be used once
    setDeferredPrompt(null);
  };

  if (isStandalone) {
    return null; // Don't show button if already installed
  }

  return (
    <button
      onClick={handleInstallClick}
      className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-xl shadow-lg hover:shadow-xl hover:scale-105 transition-all duration-300 font-bold text-sm mx-auto mb-4"
    >
      <Download size={18} />
      Instalar App Sairtech
    </button>
  );
}
