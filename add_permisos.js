const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE Usuarios ADD permisos NVARCHAR(MAX) DEFAULT '{}'`);
    console.log("Column permisos added to Usuarios");
  } catch(e) {
    if (e.message.includes("Column names in each table must be unique")) {
        console.log("Column already exists");
    } else {
        console.error(e);
    }
  }
  
  // Initialize default permissions for existing users
  try {
    const defaultPerms = JSON.stringify({
      ver_pos: true,
      anular_venta: false,
      ver_taller: true,
      ingreso_taller: true,
      ver_inventario: true,
      crear_producto: false,
      ver_clientes: true,
      ver_caja: true,
      ver_prestamos: true,
      ver_reportes: false,
      ver_empresa: false,
      gestionar_usuarios: false,
      gestionar_impresiones: false,
      ver_logs: false
    });
    
    const adminPerms = JSON.stringify({
      ver_pos: true,
      anular_venta: true,
      ver_taller: true,
      ingreso_taller: true,
      ver_inventario: true,
      crear_producto: true,
      ver_clientes: true,
      ver_caja: true,
      ver_prestamos: true,
      ver_reportes: true,
      ver_empresa: true,
      gestionar_usuarios: true,
      gestionar_impresiones: true,
      ver_logs: true
    });
    
    await prisma.$executeRawUnsafe(`UPDATE Usuarios SET permisos = '${defaultPerms}' WHERE rol != 'Administrador' AND (permisos IS NULL OR permisos = '{}')`);
    await prisma.$executeRawUnsafe(`UPDATE Usuarios SET permisos = '${adminPerms}' WHERE rol = 'Administrador' AND (permisos IS NULL OR permisos = '{}')`);
    console.log("Permissions seeded");
  } catch(e) {
    console.error(e);
  } finally {
      await prisma.$disconnect();
  }
}
main();
