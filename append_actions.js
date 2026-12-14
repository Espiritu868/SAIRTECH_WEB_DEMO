const fs = require("fs");
const path = require("path");

const newCode = `

// ==========================================
// MÓDULO PANTALLAS KNIJICO (MAYORISTA)
// ==========================================

export async function getLotesKnijico(idTienda: number | string) {
  try {
    const lotes = await prisma.lotes_Knijico.findMany({
      where: { IdTienda: Number(idTienda) },
      orderBy: { id_lote: "desc" }
    });
    return { success: true, data: lotes };
  } catch (error) {
    return { success: false, data: [] };
  }
}

export async function crearLoteKnijico(idTienda: number | string, nombre: string) {
  try {
    const nuevo = await prisma.lotes_Knijico.create({
      data: {
        IdTienda: Number(idTienda),
        nombre_lote: nombre.toUpperCase(),
        estado: "Activo"
      }
    });
    return { success: true, data: nuevo };
  } catch (error: any) {
    return { success: false, error: "Error al crear lote" };
  }
}

export async function editarLoteKnijico(idLote: number, nombre: string, estado: string) {
  try {
    const editado = await prisma.lotes_Knijico.update({
      where: { id_lote: idLote },
      data: { nombre_lote: nombre.toUpperCase(), estado }
    });
    return { success: true, data: editado };
  } catch (error) {
    return { success: false, error: "Error al editar lote" };
  }
}

export async function getPantallasKnijico(idTienda: number | string) {
  try {
    const pantallas = await prisma.pantallas_Knijico.findMany({
      where: { Lote: { IdTienda: Number(idTienda) } },
      include: { Lote: true },
      orderBy: { id_pantalla: "desc" }
    });
    return { success: true, data: pantallas };
  } catch (error) {
    return { success: false, error: "Error al cargar pantallas" };
  }
}

export async function createPantallaKnijico(data: any) {
  try {
    const nueva = await prisma.pantallas_Knijico.create({
      data: {
        id_lote: Number(data.id_lote),
        modelo_equipo: data.modelo_equipo.toUpperCase(),
        precio_compra: Number(data.precio_compra),
        precio_cliente: Number(data.precio_cliente),
        precio_tecnico: Number(data.precio_tecnico),
        stock: Number(data.stock),
        numero_caja: Number(data.numero_caja),
        codigo_barras: data.codigo_barras || null,
        estado: data.estado || "Activo"
      }
    });
    return { success: true, data: nueva };
  } catch (error: any) {
    console.error(error);
    return { success: false, error: "Error al crear pantalla" };
  }
}

export async function updatePantallaKnijico(id_pantalla: number, data: any) {
  try {
    const editada = await prisma.pantallas_Knijico.update({
      where: { id_pantalla },
      data: {
        id_lote: Number(data.id_lote),
        modelo_equipo: data.modelo_equipo.toUpperCase(),
        precio_compra: Number(data.precio_compra),
        precio_cliente: Number(data.precio_cliente),
        precio_tecnico: Number(data.precio_tecnico),
        stock: Number(data.stock),
        numero_caja: Number(data.numero_caja),
        codigo_barras: data.codigo_barras || null,
        estado: data.estado
      }
    });
    return { success: true, data: editada };
  } catch (error: any) {
    return { success: false, error: "Error al actualizar pantalla" };
  }
}

export async function updateStockPantalla(id_pantalla: number, newStock: number) {
  try {
    if (newStock < 0) return { success: false, error: "El stock no puede ser negativo" };
    
    await prisma.pantallas_Knijico.update({
      where: { id_pantalla },
      data: { stock: newStock }
    });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: "Fallo al actualizar el stock" };
  }
}
`;
fs.appendFileSync("src/app/inventario/actions.ts", newCode);
console.log("Actions appended successfully.");

