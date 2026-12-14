/**
 * Utilidades puras y síncronas para el módulo Knijico.
 * (No usar 'use server' para permitir funciones síncronas tanto en Server como en Client).
 */

export function deducirMarcaYCalidad(modeloTexto: string) {
  const upper = (modeloTexto || "").toUpperCase().trim();
  
  // Deducir Marca
  let marca = "Otras";
  if (upper.includes("IPHONE") || upper.includes("APPLE") || upper.includes("IPAD")) marca = "Apple";
  else if (upper.includes("SAMSUNG") || upper.includes("GALAXY")) marca = "Samsung";
  else if (upper.includes("XIAOMI") || upper.includes("REDMI") || upper.includes("POCO")) marca = "Xiaomi";
  else if (upper.includes("MOTO") || upper.includes("MOTOROLA")) marca = "Motorola";
  else if (upper.includes("HONOR")) marca = "Honor";
  else if (upper.includes("HUAWEI")) marca = "Huawei";
  else if (upper.includes("TECNO")) marca = "Tecno";
  else if (upper.includes("INFINIX")) marca = "Infinix";
  else if (upper.includes("ZTE") || upper.includes("BLADE")) marca = "ZTE";
  else if (upper.includes("REALME")) marca = "Realme";

  // Deducir Calidad
  let calidad = "Estándar";
  if (upper.includes("OLED SOFT") || upper.includes("SOFT")) calidad = "OLED Soft";
  else if (upper.includes("OLED HARD") || upper.includes("HARD")) calidad = "OLED Hard";
  else if (upper.includes("OLED") || upper.includes("AMOLED")) calidad = "OLED";
  else if (upper.includes("INCELL") || upper.includes("INCEL")) calidad = "Incell";
  else if (upper.includes("PRIME BLACK") || upper.includes("PRIME WHITE") || upper.includes("PRIME")) calidad = "Prime";
  else if (upper.includes("ORIGINAL") || upper.includes("ORIG")) calidad = "Original";

  return { marca, calidad };
}
