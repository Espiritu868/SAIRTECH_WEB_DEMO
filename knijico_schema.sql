BEGIN TRY
BEGIN TRAN;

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

-- AddForeignKey
ALTER TABLE [dbo].[Inventario_Knijico] ADD CONSTRAINT [Inventario_Knijico_IdTienda_fkey] FOREIGN KEY ([IdTienda]) REFERENCES [dbo].[Tiendas]([IdTienda]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Inventario_Knijico] ADD CONSTRAINT [Inventario_Knijico_id_pantalla_fkey] FOREIGN KEY ([id_pantalla]) REFERENCES [dbo].[Pantallas_Knijico]([id_pantalla]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE [dbo].[Lotes_Knijico] ALTER COLUMN [IdTienda] INT NULL;

COMMIT TRAN;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
    BEGIN
        ROLLBACK TRAN;
    END;
    THROW
END CATCH
