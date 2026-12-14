"use client";
import React from "react";

// En Modo Demostración se permite paso libre directo a operar sin bloqueo de vinculación de dispositivo.
export default function AuthBlocker({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
