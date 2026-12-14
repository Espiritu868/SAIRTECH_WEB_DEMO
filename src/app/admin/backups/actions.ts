"use server";

const DEMO_DISABLED_MESSAGE = "Deshabilitado en Modo Demostración";

export async function crearBackup() {
  return { success: false, error: DEMO_DISABLED_MESSAGE };
}

export async function restaurarBackup() {
  return { success: false, error: DEMO_DISABLED_MESSAGE };
}
