BEGIN TRY
BEGIN TRAN;
ALTER TABLE [dbo].[Pantallas_Knijico] DROP CONSTRAINT [Pantallas_Knijico_stock_df];
ALTER TABLE [dbo].[Pantallas_Knijico] DROP CONSTRAINT [Pantallas_Knijico_estado_df];
ALTER TABLE [dbo].[Pantallas_Knijico] DROP CONSTRAINT [Pantallas_Knijico_numero_caja_df];
ALTER TABLE [dbo].[Pantallas_Knijico] DROP COLUMN stock;
ALTER TABLE [dbo].[Pantallas_Knijico] DROP COLUMN estado;
ALTER TABLE [dbo].[Pantallas_Knijico] DROP COLUMN numero_caja;
COMMIT TRAN;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
    BEGIN
        ROLLBACK TRAN;
    END;
    THROW
END CATCH
