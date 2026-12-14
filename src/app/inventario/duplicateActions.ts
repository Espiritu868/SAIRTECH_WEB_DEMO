"use server";

import { prisma } from "@/lib/prisma";

export async function detectDuplicates() {
  try {
    // 1. Obtener todos los productos no eliminados, no servicios, y que no sean variables aún
    const productos = await prisma.productos.findMany({
      where: {
        eliminado: false,
        es_servicio: false,
        OR: [
          { es_variable: false },
          { es_variable: null }
        ]
      },
      select: {
        id_producto: true,
        nombre_producto: true,
        codigo_barras: true,
        precio_compra: true,
        precio_venta: true,
        id_categoria: true,
        Categoria: { select: { nombre_categoria: true } }
      }
    });

    // Helpers para la comparación difusa
    const getTokens = (name: string) => {
      return name
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // Quitar acentos
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, ' ') // Solo alfanuméricos
        .split(/\s+/)
        .filter(w => !['DE','PARA','LA','EL','Y','EN','CON','UN','UNA','LAS','LOS'].includes(w) && w.length > 0);
    };

    const isModelNumber = (word: string) => {
      if (/^\d+$/.test(word)) return true; // p.ej. "11", "12"
      if (/^[A-Z]\d{1,3}$/.test(word)) return true; // p.ej. "A51", "S20"
      if (/\d/.test(word)) {
        // Si tiene números pero es una unidad de medida, NO lo consideramos modelo
        if (/(GB|TB|MB|MHZ|W|V|WATT|AMPER|MAH|M|CM|MM|PZS|PZ|G|KG)$/.test(word)) return false;
        return true;
      }
      return false;
    };

    const isSimilar = (tokensA: string[], tokensB: string[]) => {
      const setA = new Set(tokensA);
      const setB = new Set(tokensB);

      const diffA = tokensA.filter(x => !setB.has(x));
      const diffB = tokensB.filter(x => !setA.has(x));

      // Si alguna palabra diferente contiene un número de modelo (ej: iPhone 11 vs iPhone 12), NO agrupar.
      if (diffA.some(isModelNumber) || diffB.some(isModelNumber)) return false;

      const intersection = tokensA.filter(x => setB.has(x)).length;
      const union = new Set([...tokensA, ...tokensB]).size;

      if (union === 0) return false;
      if (union <= 2 && intersection < union) return false; // Nombres muy cortos deben ser idénticos

      const jaccard = intersection / union;

      // Si comparten más del 65% de las palabras
      if (jaccard >= 0.65) return true;

      // Si solo difieren en 1 palabra cada uno (ej. colores) y comparten al menos 2
      if (diffA.length <= 1 && diffB.length <= 1 && intersection >= 2) return true;
      
      // Si uno contiene al otro, con máximo 2 palabras extra (ej. "Pantalla Samsung" y "Pantalla Samsung Negra Original")
      if ((diffA.length === 0 && diffB.length <= 2) || (diffB.length === 0 && diffA.length <= 2)) {
         if (intersection >= 2) return true;
      }

      return false;
    };

    // 2. Agrupar primero por Categoría exacta para optimizar
    const byCategory = new Map<number, any[]>();
    productos.forEach(p => {
      const catId = p.id_categoria || 0;
      if (!byCategory.has(catId)) byCategory.set(catId, []);
      byCategory.get(catId)!.push({ ...p, tokens: getTokens(p.nombre_producto) });
    });

    const gruposDuplicados = [];

    // 3. Formar clusters (grupos) difusos dentro de cada categoría
    for (const prods of byCategory.values()) {
      const processed = new Set();

      for (let i = 0; i < prods.length; i++) {
        if (processed.has(prods[i].id_producto)) continue;

        const cluster = [prods[i]];
        processed.add(prods[i].id_producto);

        for (let j = i + 1; j < prods.length; j++) {
          if (processed.has(prods[j].id_producto)) continue;

          if (isSimilar(prods[i].tokens, prods[j].tokens)) {
            cluster.push(prods[j]);
            processed.add(prods[j].id_producto);
          }
        }

        if (cluster.length > 1) {
          gruposDuplicados.push({
            categoria: cluster[0].Categoria?.nombre_categoria || 'Sin Categoría',
            nombreComun: cluster[0].nombre_producto, // Usaremos el nombre del producto base
            productos: cluster
          });
        }
      }
    }

    // Ordenar para mostrar los grupos más grandes primero
    gruposDuplicados.sort((a, b) => b.productos.length - a.productos.length);

    return { success: true, data: gruposDuplicados };
  } catch (error: any) {
    console.error("Error detectando duplicados:", error);
    return { success: false, error: "Error al escanear duplicados." };
  }
}
