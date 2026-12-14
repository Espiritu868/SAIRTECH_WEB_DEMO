import { prisma } from './prisma';

/**
 * Función centralizada para registrar errores del servidor en la base de datos.
 * @param modulo Nombre del módulo donde ocurrió el error (ej. "Proveedores", "API Ventas")
 * @param mensajeCorto Descripción breve del error
 * @param error ObjError real para extraer el stack trace o detalles técnicos
 */
export async function logError(modulo: string, mensajeCorto: string, error?: any) {
  try {
    let detalleTecnico = 'Sin detalles adicionales';
    
    if (error) {
      if (error instanceof Error) {
        detalleTecnico = error.stack || error.message;
      } else if (typeof error === 'string') {
        detalleTecnico = error;
      } else {
        detalleTecnico = JSON.stringify(error, null, 2);
      }
    }

    await prisma.log_Errores.create({
      data: {
        modulo,
        mensaje_corto: mensajeCorto,
        detalle_tecnico: detalleTecnico
      }
    });
    
    console.error(`[LOG DE SISTEMA - ${modulo}] ${mensajeCorto}`, error);
  } catch (logErr) {
    console.error('Error crítico al intentar guardar un log en la base de datos:', logErr);
  }
}
