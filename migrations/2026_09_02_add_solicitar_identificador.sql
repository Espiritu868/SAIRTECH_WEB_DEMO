-- =========================================================
-- BITÁCORA DE CAMBIOS - db_sairtech
-- Fecha: 2026-09-02
-- Autor: Sistema (Antigravity AI)
-- Descripción: Añadir campo solicitar_identificador a Categorias_Productos
-- =========================================================

-- Propósito:
--   Permite configurar por categoría si al facturar un producto se debe 
--   solicitar un identificador único (IMEI, serie, etc.) al técnico o vendedor.
--   Esto habilita recibos de garantía individualizados por producto vendido.

ALTER TABLE dbo.Categorias_Productos
ADD solicitar_identificador BIT NOT NULL DEFAULT 0;

-- Verificar:
-- SELECT id_categoria, nombre_categoria, solicitar_identificador, dias_garantia FROM dbo.Categorias_Productos;
