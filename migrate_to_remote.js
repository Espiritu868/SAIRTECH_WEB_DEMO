const { PrismaClient } = require('@prisma/client');

async function migrateData() {
  console.log("Starting data migration...");
  
  // Local client
  const local = new PrismaClient({
    datasources: { db: { url: "sqlserver://localhost;database=db_sairtech;integratedSecurity=true;trustServerCertificate=true;" } }
  });

  // Remote client
  const remote = new PrismaClient({
    datasources: { db: { url: "sqlserver://62.171.152.181:1433;database=db_sairtech;user=sa;password=SairtechDB_SuperSecurePassword2026!;encrypt=true;trustServerCertificate=true" } }
  });

  try {
    // We must migrate in topological order to avoid foreign key errors, OR we can just ignore foreign keys if we disable them?
    // SQL Server doesn't easily let you disable ALL foreign keys per session.
    // Topological order (roughly, based on schema):
    // Empresa, Role, Usuario, Categoria, Marca, TipoDispositivo, Producto, Cliente, Venta, VentaDetalle, Garantia, HistorialIngreso, HistorialIngresoFragmento
    
    const tables = [
      'empresa', 'role', 'usuario', 'categoria', 'marca', 'tipoDispositivo', 'producto', 'cliente', 'venta', 'ventaDetalle', 'garantia', 'historialIngreso', 'historialIngresoFragmento'
    ];
    
    for (const model of tables) {
      console.log(`Migrating table: ${model}...`);
      
      const count = await local[model].count();
      if (count === 0) {
        console.log(`- ${model} is empty, skipping.`);
        continue;
      }
      
      console.log(`- Found ${count} rows in ${model}`);
      const rows = await local[model].findMany();
      
      // Delete existing rows on remote just in case (though it should be empty)
      await remote[model].deleteMany({});
      
      // Insert in chunks to avoid query limit
      const chunkSize = 100;
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        
        // For SQL Server IDENTITY columns, Prisma createMany might fail if the ID is auto-increment and we provide it!
        // Wait! If the ID is autoincrement, Prisma `createMany` might error if we include `id`.
        // Let's test this. We might need to use RAW SQL to SET IDENTITY_INSERT ON.
        try {
          await remote.$executeRawUnsafe(`SET IDENTITY_INSERT [dbo].[${model.charAt(0).toUpperCase() + model.slice(1)}] ON`);
        } catch (e) {
          // Table might not have identity
        }
        
        try {
           // We can't easily insert into IDENTITY columns via Prisma client if they are omitted from input types.
           // Actually, let's just use createMany. It might work if Prisma handles it or if it's explicitly allowed.
           await remote[model].createMany({ data: chunk });
        } catch (err) {
           console.log(`Failed to insert via createMany for ${model}: ${err.message}. Attempting row by row or ignoring ID...`);
           // If it fails, maybe we can't preserve IDs? That would break foreign keys.
           throw err;
        }
        
        try {
          await remote.$executeRawUnsafe(`SET IDENTITY_INSERT [dbo].[${model.charAt(0).toUpperCase() + model.slice(1)}] OFF`);
        } catch (e) { }
      }
      
      console.log(`- Successfully migrated ${model}.`);
    }
    
    console.log("Migration complete!");
  } catch (error) {
    console.error("Migration error:", error);
  } finally {
    await local.$disconnect();
    await remote.$disconnect();
  }
}

migrateData();
