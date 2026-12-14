import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

// ============================================================================
// 0. CARGAR .env SI NO SE INYECTÓ EN EL ENTORNO (para ejecución directa con tsx)
// ============================================================================
function loadEnvIfNeeded() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvIfNeeded();

// ============================================================================
// 1. CANDADO DE SEGURIDAD OBLIGATORIO
// ============================================================================
const databaseUrl = process.env.DATABASE_URL || "";
if (!databaseUrl.toLowerCase().includes("demo")) {
  console.error("====================================================================");
  console.error("⛔ ABORTADO POR SEGURIDAD: process.env.DATABASE_URL NO contiene 'demo'.");
  console.error("   Este script SOLO puede ejecutarse sobre una base de datos DEMO.");
  console.error("   Verifica tu archivo .env o variable DATABASE_URL antes de continuar.");
  console.error("====================================================================");
  process.exit(1);
}

const prisma = new PrismaClient();

async function limpiarBaseDemo() {
  console.log("🧹 Limpiando datos previos de la base de datos demo...");

  // Eliminación en orden inverso de dependencias (FK NoAction en SQL Server)
  await prisma.escaneos_Moviles.deleteMany();
  await prisma.temp_Session_Images.deleteMany();
  await prisma.log_Errores.deleteMany();

  await prisma.auditorias_Detalles.deleteMany();
  await prisma.auditorias_Lotes.deleteMany();

  await prisma.traslados_Detalle.deleteMany();
  await prisma.traslados.deleteMany();

  await prisma.reclamos_Garantia.deleteMany();
  await prisma.detalles_Venta.deleteMany();
  await prisma.abonos_Prestamo.deleteMany();
  await prisma.prestamos.deleteMany();
  await prisma.movimientos_Caja.deleteMany();
  await prisma.ventas.deleteMany();
  await prisma.cajas.deleteMany();

  await prisma.ordenes_Reparacion.deleteMany();
  await prisma.equipos_Registrados.deleteMany();
  await prisma.marcas.deleteMany();
  await prisma.tipos_Equipo.deleteMany();

  await prisma.cuentas_Clientes.deleteMany();
  await prisma.despieces.deleteMany();

  await prisma.kardex.deleteMany();
  await prisma.inventario_Defectuoso.deleteMany();
  await prisma.inventarioVariantes.deleteMany();
  await prisma.productoVariantes.deleteMany();
  await prisma.inventarioTiendas.deleteMany();
  await prisma.productos.deleteMany();

  await prisma.inventario_Knijico.deleteMany();
  await prisma.pantallas_Knijico.deleteMany();
  await prisma.lotes_Knijico.deleteMany();
  await prisma.modelos_Knijico.deleteMany();

  await prisma.ubicaciones.deleteMany();
  await prisma.dispositivos_POS.deleteMany();
  await prisma.usuariosTiendas.deleteMany();
  await prisma.correos_Autorizados.deleteMany();
  await prisma.configuracion_Empresa.deleteMany();

  await prisma.clientes.deleteMany();
  await prisma.proveedores.deleteMany();
  await prisma.categorias_Productos.deleteMany();
  await prisma.usuarios.deleteMany();
  await prisma.tiendas.deleteMany();
}

async function seedDemo() {
  console.log("🚀 Iniciando población de datos ficticios para SAIRTECH_WEB_DEMO...");

  await limpiarBaseDemo();

  // --------------------------------------------------------------------------
  // 2. CONFIGURACIÓN DE EMPRESA Y 2 SUCURSALES
  // --------------------------------------------------------------------------
  await prisma.configuracion_Empresa.create({
    data: {
      nombre_empresa: "SairTech Demo Comercial",
      nombre_etiqueta: "SAIRTECH DEMO",
      rtn: "0801-9999-00001",
      telefono: "+504 2200-0000",
      direccion: "Boulevard Morazán, Plaza Comercial Demo, Local 101",
    },
  });

  const sucursalCentral = await prisma.tiendas.create({
    data: {
      Nombre: "Sucursal Central",
      nombre_etiqueta: "CENTRAL",
      Direccion: "Boulevard Morazán, Plaza Comercial Demo, Local 101",
      Telefono: "2200-1001",
      Estado: "Activo",
      propietario: "SairTech Demo Comercial S.A.",
      rtn: "0801-9999-00001",
      telefono_secundario: "9900-1001",
      correo_electronico: "central@demo.com",
      facebook: "facebook.com/sairtechdemo",
      instagram: "@sairtechdemo",
      politicas_garantia:
        "Garantía de demostración válida presentando su comprobante original. No cubre golpes, humedad ni manipulación externa.",
      mensaje_ticket_pos: "¡Gracias por probar SairTech OS (Modo Demostración)!",
      mensaje_ticket_taller: "Comprobante de recepción en taller - Entorno Demo.",
      mensaje_ticket_abono: "Recibo de abono registrado en Modo Demostración.",
    },
  });

  const sucursalNorte = await prisma.tiendas.create({
    data: {
      Nombre: "Sucursal Norte",
      nombre_etiqueta: "NORTE",
      Direccion: "Avenida Circunvalación, Plaza Norte Demo, Local 204",
      Telefono: "2200-2002",
      Estado: "Activo",
      propietario: "SairTech Demo Comercial S.A.",
      rtn: "0801-9999-00001",
      telefono_secundario: "9900-2002",
      correo_electronico: "norte@demo.com",
      facebook: "facebook.com/sairtechdemo",
      instagram: "@sairtechdemo",
      politicas_garantia:
        "Garantía de demostración válida presentando su comprobante original. No cubre golpes, humedad ni manipulación externa.",
      mensaje_ticket_pos: "¡Gracias por probar SairTech OS (Modo Demostración)!",
      mensaje_ticket_taller: "Comprobante de recepción en taller - Entorno Demo.",
      mensaje_ticket_abono: "Recibo de abono registrado en Modo Demostración.",
    },
  });

  const tiendas = [sucursalCentral, sucursalNorte];

  // --------------------------------------------------------------------------
  // 3. USUARIO DEMO (admin@demo.com / demo1234 / PIN 1234) + CORREO OTP
  // --------------------------------------------------------------------------
  const permisosAdmin = JSON.stringify({
    ver_pos: true,
    anular_venta: true,
    ver_taller: true,
    ingreso_taller: true,
    ver_inventario: true,
    crear_producto: true,
    autorizar_auditoria: true,
    ver_clientes: true,
    ver_caja: true,
    ver_cuadre_caja: true,
    ver_prestamos: true,
    ver_reportes: true,
    ver_empresa: true,
    gestionar_usuarios: true,
    gestionar_impresiones: true,
    ver_logs: true,
  });

  const passwordHash = await bcrypt.hash("demo1234", 10);

  const adminDemo = await prisma.usuarios.create({
    data: {
      usuario: "admin@demo.com",
      password_hash: passwordHash,
      pin: "1234",
      rol: "Administrador",
      estado: "Activo",
      permisos: permisosAdmin,
    },
  });

  await prisma.usuariosTiendas.createMany({
    data: [
      { IdUsuario: adminDemo.id_usuario, IdTienda: sucursalCentral.IdTienda },
      { IdUsuario: adminDemo.id_usuario, IdTienda: sucursalNorte.IdTienda },
    ],
  });

  await prisma.correos_Autorizados.create({
    data: {
      nombre: "Administrador Demo",
      email: "admin@demo.com",
      recibe_cierre_caja: true,
      autoriza_otp: true,
      activo: true,
    },
  });

  // --------------------------------------------------------------------------
  // 4. PROVEEDOR, CATEGORÍAS Y UBICACIONES
  // --------------------------------------------------------------------------
  const proveedorDemo = await prisma.proveedores.create({
    data: {
      empresa: "Distribuidora TechDemo Mayorista",
      nombre_contacto: "Carlos Mendoza",
      telefono: "9900-4455",
      direccion: "Parque Logístico Demo, Bodega #7",
      tipo_repuestos: "Accesorios, Equipos y Pantallas",
      estado: "Activo",
    },
  });

  const catAccesorios = await prisma.categorias_Productos.create({
    data: {
      nombre_categoria: "Accesorios",
      descripcion: "Cargadores, cables, audífonos, fundas y vidrios templados",
      dias_garantia: 15,
      aplica_regalia: false,
      es_regalia: false,
      solicitar_identificador: false,
    },
  });

  const catRepuestos = await prisma.categorias_Productos.create({
    data: {
      nombre_categoria: "Repuestos",
      descripcion: "Baterías, flex, conectores y componentes internos",
      dias_garantia: 30,
      aplica_regalia: false,
      es_regalia: false,
      solicitar_identificador: false,
    },
  });

  const catEquipos = await prisma.categorias_Productos.create({
    data: {
      nombre_categoria: "Equipos",
      descripcion: "Teléfonos inteligentes y dispositivos con número IMEI/Serie",
      dias_garantia: 90,
      aplica_regalia: true,
      es_regalia: false,
      solicitar_identificador: true,
      politicas_garantia:
        "Garantía de 90 días por defectos de fábrica. Requiere IMEI coincidente con factura.",
    },
  });

  // Crear las 3 ubicaciones (Vitrina A, Bodega B, Exhibidor C) en ambas sucursales
  const ubicacionesPorTienda: Record<
    number,
    { vitrinaA: number; bodegaB: number; exhibidorC: number }
  > = {};

  for (const tienda of tiendas) {
    const vitrinaA = await prisma.ubicaciones.create({
      data: { IdTienda: tienda.IdTienda, nombre_ubicacion: "Vitrina A" },
    });
    const bodegaB = await prisma.ubicaciones.create({
      data: { IdTienda: tienda.IdTienda, nombre_ubicacion: "Bodega B" },
    });
    const exhibidorC = await prisma.ubicaciones.create({
      data: { IdTienda: tienda.IdTienda, nombre_ubicacion: "Exhibidor C" },
    });

    ubicacionesPorTienda[tienda.IdTienda] = {
      vitrinaA: vitrinaA.id_ubicacion,
      bodegaB: bodegaB.id_ubicacion,
      exhibidorC: exhibidorC.id_ubicacion,
    };
  }

  // Catálogo base para Taller (Tipos de equipo y Marcas)
  const tipoCelular = await prisma.tipos_Equipo.create({
    data: { nombre_tipo: "Smartphone" },
  });
  await prisma.marcas.createMany({
    data: [
      { nombre_marca: "Apple", id_tipo: tipoCelular.id_tipo },
      { nombre_marca: "Samsung", id_tipo: tipoCelular.id_tipo },
      { nombre_marca: "Xiaomi", id_tipo: tipoCelular.id_tipo },
      { nombre_marca: "Motorola", id_tipo: tipoCelular.id_tipo },
    ],
  });

  // --------------------------------------------------------------------------
  // 5. CATÁLOGO: 5 PRODUCTOS NORMALES (con stock en ambas sucursales + Kardex)
  // --------------------------------------------------------------------------
  const productosNormalesSpec = [
    {
      codigo_barras: "DEMO-CHG-001",
      nombre_producto: "Cargador Rápido USB-C 20W PD",
      id_categoria: catAccesorios.id_categoria,
      precio_compra: 140,
      precio_venta: 320,
      aplica_precio_tecnico: true,
      precio_tecnico: 240,
      ubicKey: "vitrinaA" as const,
      stockCentral: 18,
      stockNorte: 14,
    },
    {
      codigo_barras: "DEMO-CBL-002",
      nombre_producto: "Cable USB-C a Lightning Trenzado 1m",
      id_categoria: catAccesorios.id_categoria,
      precio_compra: 65,
      precio_venta: 180,
      aplica_precio_tecnico: true,
      precio_tecnico: 130,
      ubicKey: "exhibidorC" as const,
      stockCentral: 25,
      stockNorte: 20,
    },
    {
      codigo_barras: "DEMO-AUD-003",
      nombre_producto: "Audífonos Bluetooth TWS Pro",
      id_categoria: catAccesorios.id_categoria,
      precio_compra: 260,
      precio_venta: 550,
      aplica_precio_tecnico: true,
      precio_tecnico: 420,
      ubicKey: "vitrinaA" as const,
      stockCentral: 10,
      stockNorte: 8,
    },
    {
      codigo_barras: "DEMO-BAT-004",
      nombre_producto: "Batería Interna iPhone 13 Alta Capacidad",
      id_categoria: catRepuestos.id_categoria,
      precio_compra: 320,
      precio_venta: 680,
      aplica_precio_tecnico: true,
      precio_tecnico: 520,
      ubicKey: "bodegaB" as const,
      stockCentral: 9,
      stockNorte: 12,
    },
    {
      codigo_barras: "DEMO-EQP-005",
      nombre_producto: "Samsung Galaxy A55 5G 128GB",
      id_categoria: catEquipos.id_categoria,
      precio_compra: 6800,
      precio_venta: 8900,
      aplica_precio_tecnico: true,
      precio_tecnico: 8200,
      ubicKey: "vitrinaA" as const,
      stockCentral: 4,
      stockNorte: 3,
    },
  ];

  const productosNormalesCreados: Array<{ id_producto: number; codigo_barras: string | null }> = [];
  const kardexInicialBatch: Array<{
    IdTienda: number;
    id_producto?: number | null;
    id_variante?: number | null;
    id_pantalla?: number | null;
    id_usuario: number;
    tipo_movimiento: string;
    cantidad: number;
    stock_restante_despues: number;
    referencia: string;
  }> = [];

  for (const spec of productosNormalesSpec) {
    const prod = await prisma.productos.create({
      data: {
        codigo_barras: spec.codigo_barras,
        nombre_producto: spec.nombre_producto,
        id_categoria: spec.id_categoria,
        precio_compra: spec.precio_compra,
        precio_venta: spec.precio_venta,
        aplica_precio_tecnico: spec.aplica_precio_tecnico,
        precio_tecnico: spec.precio_tecnico,
        id_proveedor: proveedorDemo.id_proveedor,
        eliminado: false,
        es_servicio: false,
        es_regalia: false,
        es_variable: false,
      },
    });
    productosNormalesCreados.push(prod);

    const stockPorTienda = [
      { idTienda: sucursalCentral.IdTienda, stock: spec.stockCentral },
      { idTienda: sucursalNorte.IdTienda, stock: spec.stockNorte },
    ];

    for (const s of stockPorTienda) {
      await prisma.inventarioTiendas.create({
        data: {
          IdTienda: s.idTienda,
          id_producto: prod.id_producto,
          stock: s.stock,
          stock_minimo: 3,
          id_ubicacion: ubicacionesPorTienda[s.idTienda][spec.ubicKey],
          precio_compra: spec.precio_compra,
          precio_venta: spec.precio_venta,
          eliminado: false,
        },
      });

      kardexInicialBatch.push({
        IdTienda: s.idTienda,
        id_producto: prod.id_producto,
        id_usuario: adminDemo.id_usuario,
        tipo_movimiento: "ENTRADA_INICIAL",
        cantidad: s.stock,
        stock_restante_despues: s.stock,
        referencia: "Carga inicial inventario demo",
      });
    }
  }

  // --------------------------------------------------------------------------
  // 6. CATÁLOGO: 2 PRODUCTOS CON VARIANTES (InventarioVariantes + Kardex)
  // --------------------------------------------------------------------------
  const productosVariablesSpec = [
    {
      codigo_barras: "DEMO-FND-006",
      nombre_producto: "Funda Silicona MagSafe",
      id_categoria: catAccesorios.id_categoria,
      precio_compra: 95,
      precio_venta: 250,
      precio_tecnico: 180,
      ubicKey: "exhibidorC" as const,
      variantes: [
        { codigo: "DEMO-FND-IP13", nombre: "iPhone 13", stockCentral: 8, stockNorte: 6 },
        { codigo: "DEMO-FND-IP13PM", nombre: "iPhone 13 Pro Max", stockCentral: 7, stockNorte: 5 },
        { codigo: "DEMO-FND-IP14", nombre: "iPhone 14", stockCentral: 9, stockNorte: 7 },
        { codigo: "DEMO-FND-IP14PM", nombre: "iPhone 14 Pro Max", stockCentral: 6, stockNorte: 8 },
        { codigo: "DEMO-FND-IP15", nombre: "iPhone 15", stockCentral: 10, stockNorte: 9 },
        { codigo: "DEMO-FND-IP15PM", nombre: "iPhone 15 Pro Max", stockCentral: 8, stockNorte: 10 },
      ],
    },
    {
      codigo_barras: "DEMO-VDR-007",
      nombre_producto: "Vidrio Templado 9D Full Glue",
      id_categoria: catAccesorios.id_categoria,
      precio_compra: 25,
      precio_venta: 120,
      precio_tecnico: 75,
      ubicKey: "vitrinaA" as const,
      variantes: [
        { codigo: "DEMO-VDR-IP1314", nombre: "iPhone 13 / 14", stockCentral: 20, stockNorte: 15 },
        { codigo: "DEMO-VDR-IP15PM", nombre: "iPhone 15 Pro Max", stockCentral: 18, stockNorte: 14 },
        { codigo: "DEMO-VDR-SMA55", nombre: "Samsung Galaxy A54 / A55", stockCentral: 16, stockNorte: 12 },
        { codigo: "DEMO-VDR-SMS24U", nombre: "Samsung Galaxy S24 Ultra", stockCentral: 12, stockNorte: 10 },
        { codigo: "DEMO-VDR-RN13", nombre: "Xiaomi Redmi Note 13", stockCentral: 15, stockNorte: 11 },
        { codigo: "DEMO-VDR-MTG54", nombre: "Motorola Moto G54", stockCentral: 10, stockNorte: 9 },
      ],
    },
  ];

  let varianteParaTraslado: { id_producto: number; id_variante: number } | null = null;

  for (const spec of productosVariablesSpec) {
    const prodPadre = await prisma.productos.create({
      data: {
        codigo_barras: spec.codigo_barras,
        nombre_producto: spec.nombre_producto,
        id_categoria: spec.id_categoria,
        precio_compra: spec.precio_compra,
        precio_venta: spec.precio_venta,
        aplica_precio_tecnico: true,
        precio_tecnico: spec.precio_tecnico,
        id_proveedor: proveedorDemo.id_proveedor,
        eliminado: false,
        es_servicio: false,
        es_regalia: false,
        es_variable: true,
      },
    });

    // Registrar fila padre en InventarioTiendas (stock 0 + ubicación asignada para picking)
    for (const tienda of tiendas) {
      await prisma.inventarioTiendas.create({
        data: {
          IdTienda: tienda.IdTienda,
          id_producto: prodPadre.id_producto,
          stock: 0,
          stock_minimo: 5,
          id_ubicacion: ubicacionesPorTienda[tienda.IdTienda][spec.ubicKey],
          precio_compra: spec.precio_compra,
          precio_venta: spec.precio_venta,
          eliminado: false,
        },
      });
    }

    for (const v of spec.variantes) {
      const variante = await prisma.productoVariantes.create({
        data: {
          id_producto: prodPadre.id_producto,
          codigo_barras: v.codigo,
          nombre_variante: v.nombre,
          precio_compra: spec.precio_compra,
          precio_venta: spec.precio_venta,
          precio_tecnico: spec.precio_tecnico,
          eliminado: false,
        },
      });

      if (v.codigo === "DEMO-FND-IP15PM") {
        varianteParaTraslado = {
          id_producto: prodPadre.id_producto,
          id_variante: variante.id_variante,
        };
      }

      const stocksVar = [
        { idTienda: sucursalCentral.IdTienda, stock: v.stockCentral },
        { idTienda: sucursalNorte.IdTienda, stock: v.stockNorte },
      ];

      for (const sv of stocksVar) {
        await prisma.inventarioVariantes.create({
          data: {
            id_variante: variante.id_variante,
            IdTienda: sv.idTienda,
            stock: sv.stock,
            precio_compra: spec.precio_compra,
            precio_venta: spec.precio_venta,
            precio_tecnico: spec.precio_tecnico,
          },
        });

        kardexInicialBatch.push({
          IdTienda: sv.idTienda,
          id_producto: prodPadre.id_producto,
          id_variante: variante.id_variante,
          id_usuario: adminDemo.id_usuario,
          tipo_movimiento: "ENTRADA_INICIAL",
          cantidad: sv.stock,
          stock_restante_despues: sv.stock,
          referencia: `Carga inicial variante demo (${v.nombre})`,
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 7. CATÁLOGO: 2 PANTALLAS KNIJICO (Lotes, Modelos, Pantallas, Inventario + Caja)
  // --------------------------------------------------------------------------
  const modeloIphone13 = await prisma.modelos_Knijico.create({
    data: {
      nombre_oficial: "iPhone 13 OLED GX",
      marca: "Apple",
      calidad: "OLED GX",
      stock_minimo_alerta: 2,
      activo: true,
    },
  });

  const modeloSamsungA54 = await prisma.modelos_Knijico.create({
    data: {
      nombre_oficial: "Samsung Galaxy A54 Service Pack",
      marca: "Samsung",
      calidad: "Service Pack",
      stock_minimo_alerta: 2,
      activo: true,
    },
  });

  const loteKnijicoDemo = await prisma.lotes_Knijico.create({
    data: {
      IdTienda: sucursalNorte.IdTienda,
      nombre_lote: "Lote Demo #1 - Pantallas Premium",
      estado: "Activo",
    },
  });

  const pantalla1Creada = await prisma.pantallas_Knijico.create({
    data: {
      id_lote: loteKnijicoDemo.id_lote,
      modelo_equipo: "iPhone 13 OLED GX",
      precio_compra: 1150,
      precio_cliente: 2400,
      precio_tecnico: 1850,
      eliminado: false,
      id_modelo_base: modeloIphone13.id_modelo_base,
    },
  });

  const pantalla1 = await prisma.pantallas_Knijico.update({
    where: { id_pantalla: pantalla1Creada.id_pantalla },
    data: { codigo_barras: "7" + String(pantalla1Creada.id_pantalla).padStart(12, "0") },
  });

  const pantalla2Creada = await prisma.pantallas_Knijico.create({
    data: {
      id_lote: loteKnijicoDemo.id_lote,
      modelo_equipo: "Samsung Galaxy A54 Service Pack",
      precio_compra: 980,
      precio_cliente: 2100,
      precio_tecnico: 1600,
      eliminado: false,
      id_modelo_base: modeloSamsungA54.id_modelo_base,
    },
  });

  const pantalla2 = await prisma.pantallas_Knijico.update({
    where: { id_pantalla: pantalla2Creada.id_pantalla },
    data: { codigo_barras: "7" + String(pantalla2Creada.id_pantalla).padStart(12, "0") },
  });

  const inventariosKnijico = [
    { IdTienda: sucursalNorte.IdTienda, id_pantalla: pantalla1.id_pantalla, stock: 6, numero_caja: 2 },
    { IdTienda: sucursalCentral.IdTienda, id_pantalla: pantalla1.id_pantalla, stock: 3, numero_caja: 1 },
    { IdTienda: sucursalNorte.IdTienda, id_pantalla: pantalla2.id_pantalla, stock: 5, numero_caja: 4 },
    { IdTienda: sucursalCentral.IdTienda, id_pantalla: pantalla2.id_pantalla, stock: 2, numero_caja: 2 },
  ];

  for (const ik of inventariosKnijico) {
    await prisma.inventario_Knijico.create({ data: ik });
    kardexInicialBatch.push({
      IdTienda: ik.IdTienda,
      id_pantalla: ik.id_pantalla,
      id_usuario: adminDemo.id_usuario,
      tipo_movimiento: "ENTRADA_INICIAL",
      cantidad: ik.stock,
      stock_restante_despues: ik.stock,
      referencia: `Carga inicial Knijico demo (Caja #${ik.numero_caja})`,
    });
  }

  // Insertar Kardex inicial en lotes
  for (let i = 0; i < kardexInicialBatch.length; i += 50) {
    await prisma.kardex.createMany({ data: kardexInicialBatch.slice(i, i + 50) });
  }

  // --------------------------------------------------------------------------
  // 8. CLIENTES: CONSUMIDOR FINAL + 3 CLIENTES GENÉRICOS
  // --------------------------------------------------------------------------
  await prisma.clientes.createMany({
    data: [
      {
        numero_identidad: "0000-0000-00000",
        nombre: "Consumidor",
        apellido: "Final",
        telefono: "0000-0000",
        correo: "consumidor@demo.com",
        estado: "Activo",
      },
      {
        numero_identidad: "0801-1992-04512",
        nombre: "María",
        apellido: "González",
        telefono: "9811-2233",
        correo: "maria.gonzalez@demo.com",
        estado: "Activo",
      },
      {
        numero_identidad: "0801-1988-07834",
        nombre: "José",
        apellido: "Ramírez",
        telefono: "9722-3344",
        correo: "jose.ramirez@demo.com",
        estado: "Activo",
      },
      {
        numero_identidad: "0501-1995-01920",
        nombre: "Sofía",
        apellido: "Castillo",
        telefono: "9633-4455",
        correo: "sofia.castillo@demo.com",
        estado: "Activo",
      },
    ],
  });

  // --------------------------------------------------------------------------
  // 9. OPERACIÓN LISTA AL ENTRAR: CAJA ABIERTA + SOLICITUD DE TRASLADO PENDIENTE
  // --------------------------------------------------------------------------
  const cajaAbierta = await prisma.cajas.create({
    data: {
      IdTienda: sucursalCentral.IdTienda,
      id_usuario_abre: adminDemo.id_usuario,
      fecha_apertura: new Date(),
      monto_inicial: 2500.0,
      estado: "Abierta",
    },
  });

  const productoNormalTraslado = productosNormalesCreados[0]; // Cargador Rápido USB-C 20W PD

  const solicitudPendiente = await prisma.traslados.create({
    data: {
      IdTiendaOrigen: sucursalNorte.IdTienda,
      IdTiendaDestino: sucursalCentral.IdTienda,
      IdUsuarioEmisor: adminDemo.id_usuario,
      estado: "Pendiente",
      nota: "Solicitud demo lista para picking, ubicación física y OTP en pantalla",
      Detalles: {
        create: [
          {
            id_producto: productoNormalTraslado.id_producto,
            id_variante: null,
            id_pantalla: null,
            cantidad: 2,
          },
          {
            id_producto: varianteParaTraslado!.id_producto,
            id_variante: varianteParaTraslado!.id_variante,
            id_pantalla: null,
            cantidad: 2,
          },
          {
            id_producto: null,
            id_variante: null,
            id_pantalla: pantalla1.id_pantalla,
            cantidad: 1,
          },
        ],
      },
    },
  });

  console.log("====================================================================");
  console.log("✅ Base de datos DEMO poblada exitosamente:");
  console.log(`   • Sucursales: ${sucursalCentral.Nombre} (ID ${sucursalCentral.IdTienda}), ${sucursalNorte.Nombre} (ID ${sucursalNorte.IdTienda})`);
  console.log(`   • Usuario Demo: admin@demo.com / demo1234 (PIN: 1234)`);
  console.log(`   • Categorías: Accesorios, Repuestos, Equipos (IMEI + 90 días garantía)`);
  console.log(`   • Ubicaciones por sucursal: Vitrina A, Bodega B, Exhibidor C`);
  console.log(`   • Catálogo: 5 productos normales, 2 productos con variantes (12 SKUs), 2 pantallas Knijico`);
  console.log(`   • Clientes: Consumidor Final + 3 clientes ficticios`);
  console.log(`   • Caja abierta en Sucursal Central (ID #${cajaAbierta.id_caja}, monto inicial L. 2,500.00)`);
  console.log(`   • Solicitud de Traslado Pendiente #${solicitudPendiente.IdTraslado} (Sucursal Norte → Sucursal Central)`);
  console.log("====================================================================");
}

seedDemo()
  .catch((err) => {
    console.error("❌ Error poblando la base de datos demo:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
