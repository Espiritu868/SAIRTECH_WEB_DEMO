"use server";
import { prisma } from "@/lib/prisma";

export async function uploadTempImageFormData(formData: FormData) {
  try {
    const sessionId = formData.get("sessionId") as string;
    const file = formData.get("file") as File;
    
    if (!sessionId || !file) {
      return { success: false, error: "Faltan datos en el envío." };
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64Str = buffer.toString("base64");
    const mimeType = file.type || "image/jpeg";
    const fullBase64 = `data:${mimeType};base64,${base64Str}`;
    
    await prisma.temp_Session_Images.create({
      data: {
        id_session: sessionId,
        imagen_base64: fullBase64
      }
    });
    
    return { success: true, base64: fullBase64 };
  } catch (error: any) {
    console.error(error);
    return { success: false, error: "Error enviando la imagen: " + error.message };
  }
}

export async function fetchTempImages(sessionId: string) {
  try {
    const images = await prisma.temp_Session_Images.findMany({
      where: { id_session: sessionId }
    });
    
    // Optionally delete them after fetching so they don't pile up or get fetched twice
    if (images.length > 0) {
      await prisma.temp_Session_Images.deleteMany({
        where: { id_session: sessionId }
      });
    }

    return { success: true, data: images.map(img => img.imagen_base64) };
  } catch (error) {
    console.error(error);
    return { success: false, error: "Error recuperando imágenes." };
  }
}
