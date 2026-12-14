BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[Inventario_Defectuoso] ALTER COLUMN [fecha_registro] DATETIME2 NOT NULL;
ALTER TABLE [dbo].[Inventario_Defectuoso] ADD CONSTRAINT [Inventario_Defectuoso_estado_df] DEFAULT 'Pendiente' FOR [estado];

-- AlterTable
ALTER TABLE [dbo].[Lotes_Knijico] ALTER COLUMN [IdTienda] INT NULL;

-- AlterTable
ALTER TABLE [dbo].[Reclamos_Garantia] ALTER COLUMN [fecha_reclamo] DATETIME2 NULL;
ALTER TABLE [dbo].[Reclamos_Garantia] ADD CONSTRAINT [Reclamos_Garantia_estado_df] DEFAULT 'En Revisión' FOR [estado];

-- AlterTable
ALTER TABLE [dbo].[Traslados] DROP CONSTRAINT [DF__Traslados__estad__351DDF8C];
EXEC SP_RENAME N'dbo.PK__Traslado__9FEFD23CE596E5F0', N'Traslados_pkey';
ALTER TABLE [dbo].[Traslados] ADD CONSTRAINT [Traslados_estado_df] DEFAULT 'Completado' FOR [estado];

-- AlterTable
EXEC SP_RENAME N'dbo.PK__Traslado__E43646A51C550C4D', N'Traslados_Detalle_pkey';

-- AlterTable
ALTER TABLE [dbo].[Usuarios] DROP CONSTRAINT [DF__Usuarios__permis__29AC2CE0];
ALTER TABLE [dbo].[Usuarios] ADD CONSTRAINT [Usuarios_permisos_df] DEFAULT '{}' FOR [permisos];

-- AlterTable
ALTER TABLE [dbo].[Ventas] DROP CONSTRAINT [DF__Ventas__estado__2AA05119];
ALTER TABLE [dbo].[Ventas] ALTER COLUMN [fecha_anulacion] DATETIME2 NULL;
ALTER TABLE [dbo].[Ventas] ADD CONSTRAINT [Ventas_estado_df] DEFAULT 'Completada' FOR [estado];

-- CreateTable
CREATE TABLE [dbo].[Inventario_Knijico] (
    [id_inventario] INT NOT NULL IDENTITY(1,1),
    [IdTienda] INT NOT NULL,
    [id_pantalla] INT NOT NULL,
    [stock] INT NOT NULL CONSTRAINT [Inventario_Knijico_stock_df] DEFAULT 0,
    [numero_caja] INT NOT NULL CONSTRAINT [Inventario_Knijico_numero_caja_df] DEFAULT 1,
    CONSTRAINT [Inventario_Knijico_pkey] PRIMARY KEY CLUSTERED ([id_inventario]),
    CONSTRAINT [Inventario_Knijico_IdTienda_id_pantalla_key] UNIQUE NONCLUSTERED ([IdTienda],[id_pantalla])
);

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Inventario_Defectuoso_Productos', 'Inventario_Defectuoso_id_producto_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Inventario_Defectuoso_Tiendas', 'Inventario_Defectuoso_IdTienda_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Inventario_Defectuoso_Usuarios', 'Inventario_Defectuoso_id_usuario_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Reclamos_Detalle', 'Reclamos_Garantia_id_detalle_venta_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Reclamos_Usuario', 'Reclamos_Garantia_id_usuario_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Traslados_Destino', 'Traslados_IdTiendaDestino_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Traslados_Origen', 'Traslados_IdTiendaOrigen_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Traslados_Usuario', 'Traslados_IdUsuarioEmisor_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_Traslados_Detalle_Pantallas_Knijico', 'Traslados_Detalle_id_pantalla_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_TrasladosDetalle_Producto', 'Traslados_Detalle_id_producto_fkey', 'OBJECT';

-- RenameForeignKey
EXEC sp_rename 'dbo.FK_TrasladosDetalle_Traslado', 'Traslados_Detalle_IdTraslado_fkey', 'OBJECT';

-- AddForeignKey
ALTER TABLE [dbo].[Inventario_Knijico] ADD CONSTRAINT [Inventario_Knijico_IdTienda_fkey] FOREIGN KEY ([IdTienda]) REFERENCES [dbo].[Tiendas]([IdTienda]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Inventario_Knijico] ADD CONSTRAINT [Inventario_Knijico_id_pantalla_fkey] FOREIGN KEY ([id_pantalla]) REFERENCES [dbo].[Pantallas_Knijico]([id_pantalla]) ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

