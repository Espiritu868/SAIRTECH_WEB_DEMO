const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE Traslados (
      IdTraslado INT IDENTITY(1,1) PRIMARY KEY,
      IdTiendaOrigen INT NOT NULL,
      IdTiendaDestino INT NOT NULL,
      IdUsuarioEmisor INT NOT NULL,
      fecha_traslado DATETIME2 DEFAULT CURRENT_TIMESTAMP NOT NULL,
      estado NVARCHAR(50) DEFAULT 'Completado' NOT NULL,
      nota NVARCHAR(500),
      CONSTRAINT FK_Traslados_Origen FOREIGN KEY (IdTiendaOrigen) REFERENCES Tiendas(IdTienda),
      CONSTRAINT FK_Traslados_Destino FOREIGN KEY (IdTiendaDestino) REFERENCES Tiendas(IdTienda),
      CONSTRAINT FK_Traslados_Usuario FOREIGN KEY (IdUsuarioEmisor) REFERENCES Usuarios(id_usuario)
    );
    CREATE TABLE Traslados_Detalle (
      IdDetalle INT IDENTITY(1,1) PRIMARY KEY,
      IdTraslado INT NOT NULL,
      id_producto INT NOT NULL,
      cantidad INT NOT NULL,
      CONSTRAINT FK_TrasladosDetalle_Traslado FOREIGN KEY (IdTraslado) REFERENCES Traslados(IdTraslado) ON DELETE CASCADE,
      CONSTRAINT FK_TrasladosDetalle_Producto FOREIGN KEY (id_producto) REFERENCES Productos(id_producto)
    );
  `);
  console.log('Tables created');
}

run().catch(console.error).finally(()=>prisma.$disconnect());
