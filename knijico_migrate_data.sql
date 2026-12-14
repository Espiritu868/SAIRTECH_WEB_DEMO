INSERT INTO [dbo].[Inventario_Knijico] (IdTienda, id_pantalla, stock, numero_caja)
SELECT l.IdTienda, p.id_pantalla, p.stock, p.numero_caja
FROM [dbo].[Pantallas_Knijico] p
JOIN [dbo].[Lotes_Knijico] l ON p.id_lote = l.id_lote
WHERE l.IdTienda IS NOT NULL;
