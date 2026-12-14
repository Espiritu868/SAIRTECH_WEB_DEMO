"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { getTiendas } from "@/app/admin/empresa/actions";

export type DemoStoreOption = {
  IdTienda: number;
  Nombre: string;
};

type StoreContextType = {
  activeStoreId: number | null;
  setActiveStoreId: (id: number) => void;
  isDeviceBound: boolean;
  boundStoreName: string | null;
  deviceUUID: string | null;
  stores: DemoStoreOption[];
};

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const DEFAULT_DEMO_STORE: DemoStoreOption = {
  IdTienda: 1,
  Nombre: "Sucursal Central",
};

const generateUUID = () => {
  return (
    "SRT-DEV-" +
    Math.random().toString(36).substring(2, 10).toUpperCase() +
    "-" +
    Math.random().toString(36).substring(2, 10).toUpperCase()
  );
};

export const StoreProvider = ({ children }: { children: ReactNode }) => {
  const [activeStoreId, setActiveStoreIdState] = useState<number | null>(null);
  const [isDeviceBound, setIsDeviceBound] = useState(true);
  const [boundStoreName, setBoundStoreName] = useState<string | null>(DEFAULT_DEMO_STORE.Nombre);
  const [deviceUUID, setDeviceUUID] = useState<string | null>(null);
  const [stores, setStores] = useState<DemoStoreOption[]>([]);

  useEffect(() => {
    const initDemoStore = async () => {
      // 1. Mantener UUID del navegador para compatibilidad con vistas que lo consulten
      let currentUuid = localStorage.getItem("sairtech_device_uuid");
      if (!currentUuid) {
        currentUuid = generateUUID();
        localStorage.setItem("sairtech_device_uuid", currentUuid);
      }
      setDeviceUUID(currentUuid);

      // 2. Cargar sucursales activas para auto-seleccionar y permitir cambio libre en Demo
      let activeStores: DemoStoreOption[] = [];
      try {
        const res = await getTiendas();
        if (res.success && Array.isArray(res.data)) {
          activeStores = res.data
            .filter((t) => !t.Estado || t.Estado === "Activo")
            .map((t) => ({ IdTienda: t.IdTienda, Nombre: t.Nombre }));
        }
      } catch (err) {
        console.error("Error cargando sucursales en modo demo:", err);
      }

      if (activeStores.length === 0) {
        activeStores = [DEFAULT_DEMO_STORE];
      }
      setStores(activeStores);

      // 3. Si hay una sucursal válida en localStorage usarla; de lo contrario auto-seleccionar la primera activa (Sucursal Central)
      const savedStoreRaw = localStorage.getItem("sairtech_active_store");
      const savedStoreId = savedStoreRaw ? Number(savedStoreRaw) : NaN;
      const selected =
        activeStores.find((s) => s.IdTienda === savedStoreId) || activeStores[0];

      setActiveStoreIdState(selected.IdTienda);
      setBoundStoreName(selected.Nombre);
      setIsDeviceBound(true);
      localStorage.setItem("sairtech_active_store", selected.IdTienda.toString());
      localStorage.setItem("sairtech_store_name", selected.Nombre);
    };

    initDemoStore();
  }, []);

  const setActiveStoreId = (id: number) => {
    const found = stores.find((s) => s.IdTienda === id);
    const nextName = found?.Nombre || `Sucursal #${id}`;
    setActiveStoreIdState(id);
    setBoundStoreName(nextName);
    setIsDeviceBound(true);
    localStorage.setItem("sairtech_active_store", id.toString());
    localStorage.setItem("sairtech_store_name", nextName);
  };

  return (
    <StoreContext.Provider
      value={{
        activeStoreId,
        setActiveStoreId,
        isDeviceBound,
        boundStoreName,
        deviceUUID,
        stores,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (context === undefined) {
    throw new Error("useStore must be used within a StoreProvider");
  }
  return context;
};
