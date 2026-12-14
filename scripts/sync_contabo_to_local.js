const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { Prisma, PrismaClient } = require("@prisma/client");

const PROJECT_DIR = path.resolve(__dirname, "..");
const ENV_CONTABO_PATH = path.join(PROJECT_DIR, ".env.contabo");
const LOCAL_REAL_DB = "db_sairtech_real";
const LOCAL_MASTER_URL =
  "sqlserver://localhost;database=master;integratedSecurity=true;trustServerCertificate=true;";
const LOCAL_REAL_URL = `sqlserver://localhost;database=${LOCAL_REAL_DB};integratedSecurity=true;trustServerCertificate=true;`;

function loadContaboUrl() {
  if (process.env.CONTABO_DATABASE_URL) {
    return process.env.CONTABO_DATABASE_URL.trim();
  }
  if (!fs.existsSync(ENV_CONTABO_PATH)) {
    throw new Error(
      `No se encontró el archivo ${ENV_CONTABO_PATH} con CONTABO_DATABASE_URL.`
    );
  }
  const lines = fs.readFileSync(ENV_CONTABO_PATH, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    if (key === "CONTABO_DATABASE_URL") {
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      return val;
    }
  }
  throw new Error("CONTABO_DATABASE_URL no está definido en .env.contabo.");
}

async function ensureLocalDatabaseExists() {
  const master = new PrismaClient({
    datasources: { db: { url: LOCAL_MASTER_URL } },
  });
  try {
    await master.$executeRawUnsafe(
      `IF DB_ID(N'${LOCAL_REAL_DB}') IS NULL CREATE DATABASE [${LOCAL_REAL_DB}];`
    );
  } finally {
    await master.$disconnect();
  }
}

function toSqlLiteral(val, dataType) {
  if (val === null || val === undefined) return "NULL";
  const dt = (dataType || "").toLowerCase();

  if (dt === "bit") {
    return val === true || val === 1 || val === "1" || val === "true" ? "1" : "0";
  }

  if (["int", "bigint", "smallint", "tinyint", "decimal", "numeric", "money", "smallmoney", "float", "real"].includes(dt)) {
    if (typeof val === "bigint") return val.toString();
    if (Prisma.Decimal && Prisma.Decimal.isDecimal(val)) return val.toString();
    if (typeof val === "object" && typeof val.toFixed === "function") return val.toString();
    const n = Number(val);
    return Number.isFinite(n) ? String(val).trim() : "NULL";
  }

  if (["datetime", "datetime2", "smalldatetime", "date"].includes(dt) || val instanceof Date) {
    const d = val instanceof Date ? val : new Date(val);
    if (isNaN(d.getTime())) return "NULL";
    const iso = d.toISOString().replace("Z", "");
    return `CONVERT(DATETIME2(3), '${iso}', 126)`;
  }

  if (typeof val === "boolean") return val ? "1" : "0";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "bigint") return val.toString();
  if (Buffer.isBuffer(val) || ArrayBuffer.isView(val)) {
    return "0x" + Buffer.from(val).toString("hex");
  }
  if (Prisma.Decimal && Prisma.Decimal.isDecimal(val)) {
    return val.toString();
  }
  if (typeof val === "object" && typeof val.toFixed === "function") {
    return val.toString();
  }
  const str = String(val).replace(/\0/g, "").replace(/'/g, "''");
  return `N'${str}'`;
}

async function getTableSchemaMeta(client, tableName) {
  const cols = await client.$queryRaw`
    SELECT
      c.COLUMN_NAME,
      c.DATA_TYPE,
      c.ORDINAL_POSITION,
      CAST(COLUMNPROPERTY(OBJECT_ID(QUOTENAME(c.TABLE_SCHEMA) + '.' + QUOTENAME(c.TABLE_NAME)), c.COLUMN_NAME, 'IsIdentity') AS INT) AS IS_IDENTITY
    FROM INFORMATION_SCHEMA.COLUMNS c
    WHERE c.TABLE_SCHEMA = 'dbo' AND c.TABLE_NAME = ${tableName}
    ORDER BY c.ORDINAL_POSITION
  `;
  return cols;
}

async function insertBatchWithIdentity(
  local,
  tableName,
  commonCols,
  rows,
  hasIdentity,
  chunkSize
) {
  const colList = commonCols.map((c) => `[${c.COLUMN_NAME}]`).join(", ");

  await local.$transaction(
    async (tx) => {
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const valueTuples = chunk.map((row) => {
          const literals = commonCols.map((c) => toSqlLiteral(row[c.COLUMN_NAME], c.DATA_TYPE));
          return `(${literals.join(", ")})`;
        });

        const insertStmt = `INSERT INTO [dbo].[${tableName}] (${colList}) VALUES ${valueTuples.join(", ")};`;
        const fullBatch = hasIdentity
          ? `SET IDENTITY_INSERT [dbo].[${tableName}] ON;\n${insertStmt}\nSET IDENTITY_INSERT [dbo].[${tableName}] OFF;`
          : insertStmt;

        await tx.$executeRawUnsafe(fullBatch);
      }
    },
    { maxWait: 20000, timeout: 120000 }
  );
}

async function main() {
  const startTime = Date.now();
  const remoteUrl = loadContaboUrl();

  console.log("=========================================================");
  console.log("  SINCRONIZACION SOLO LECTURA: CONTABO -> BD LOCAL REAL  ");
  console.log("=========================================================");
  console.log(`Destino local: ${LOCAL_REAL_DB} (tus datos de prueba no se tocan)`);

  // 1. Verificar conexion de solo lectura a Contabo antes de modificar nada en local
  const remote = new PrismaClient({
    datasources: { db: { url: remoteUrl } },
  });

  try {
    console.log("[1/4] Verificando conexion con Contabo (solo lectura)...");
    await remote.$queryRawUnsafe("SELECT 1 AS ok");
    console.log("      Conexion con Contabo OK.");

    // 2. Asegurar existencia de db_sairtech_real en localhost y sincronizar esquema Prisma
    console.log(`[2/4] Verificando base local '${LOCAL_REAL_DB}' y esquema Prisma...`);
    await ensureLocalDatabaseExists();
    execSync("npx.cmd prisma db push --skip-generate --accept-data-loss", {
      cwd: PROJECT_DIR,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: LOCAL_REAL_URL },
    });

    const local = new PrismaClient({
      datasources: { db: { url: LOCAL_REAL_URL } },
    });

    try {
      const dbCheck = await local.$queryRawUnsafe("SELECT DB_NAME() AS active_db");
      console.log(`      Base local activa: ${dbCheck?.[0]?.active_db || LOCAL_REAL_DB}`);

      console.log("[3/4] Limpiando copia local previa (Contabo NO se modifica)...");
      await local.$executeRawUnsafe(
        "EXEC sp_MSforeachtable 'ALTER TABLE ? NOCHECK CONSTRAINT ALL'"
      );
      await local.$executeRawUnsafe("EXEC sp_MSforeachtable 'DELETE FROM ?'");

      const models = Prisma.dmmf.datamodel.models;
      console.log(`[4/4] Copiando ${models.length} tablas desde Contabo...`);

      let totalRowsCopied = 0;
      for (let idx = 0; idx < models.length; idx++) {
        const model = models[idx];
        const tableName = model.name;

        const [remoteColsMeta, localColsMeta] = await Promise.all([
          getTableSchemaMeta(remote, tableName),
          getTableSchemaMeta(local, tableName),
        ]);

        if (!remoteColsMeta || remoteColsMeta.length === 0) {
          console.log(
            `      [${String(idx + 1).padStart(2, "0")}/${models.length}] ${tableName}: omitida (no existe en Contabo)`
          );
          continue;
        }

        const remoteColMap = new Map(
          remoteColsMeta.map((c) => [c.COLUMN_NAME.toLowerCase(), c])
        );
        const commonCols = localColsMeta.filter((lc) =>
          remoteColMap.has(lc.COLUMN_NAME.toLowerCase())
        );

        // Advertir si hay diferencia de tipo de dato entre Contabo y local
        for (const lc of commonCols) {
          const rc = remoteColMap.get(lc.COLUMN_NAME.toLowerCase());
          if (rc && rc.DATA_TYPE !== lc.DATA_TYPE) {
            console.warn(
              `      [AVISO ESQUEMA] ${tableName}.${lc.COLUMN_NAME}: Contabo=${rc.DATA_TYPE}, Local=${lc.DATA_TYPE}`
            );
          }
        }

        const hasIdentity = commonCols.some((c) => Number(c.IS_IDENTITY) === 1);
        const selectColList = commonCols
          .map((c) => `[${remoteColMap.get(c.COLUMN_NAME.toLowerCase()).COLUMN_NAME}] AS [${c.COLUMN_NAME}]`)
          .join(", ");

        const scalarFields = model.fields.filter((f) => f.kind === "scalar");
        const pkField = scalarFields.find((f) => f.isId);

        const isBlobTable = [
          "Productos",
          "Temp_Session_Images",
          "Configuracion_Empresa",
        ].includes(tableName);
        const fetchBatch = isBlobTable ? 50 : 400;
        const insertChunkSize = isBlobTable ? 10 : 100;

        let copiedForTable = 0;

        const localPkMeta = pkField
          ? commonCols.find((c) => c.COLUMN_NAME.toLowerCase() === pkField.name.toLowerCase())
          : null;

        if (localPkMeta && remoteColMap.has(localPkMeta.COLUMN_NAME.toLowerCase())) {
          const remotePkName = remoteColMap.get(localPkMeta.COLUMN_NAME.toLowerCase()).COLUMN_NAME;
          const isNumericPk = ["int", "bigint", "smallint", "tinyint"].includes(
            (localPkMeta.DATA_TYPE || "").toLowerCase()
          );
          let lastPk = null;

          while (true) {
            let rows;
            if (lastPk === null) {
              rows = await remote.$queryRawUnsafe(
                `SELECT TOP (${fetchBatch}) ${selectColList} FROM [dbo].[${tableName}] ORDER BY [${remotePkName}] ASC`
              );
            } else {
              const pkLit = isNumericPk ? String(lastPk) : toSqlLiteral(lastPk, localPkMeta.DATA_TYPE);
              rows = await remote.$queryRawUnsafe(
                `SELECT TOP (${fetchBatch}) ${selectColList} FROM [dbo].[${tableName}] WHERE [${remotePkName}] > ${pkLit} ORDER BY [${remotePkName}] ASC`
              );
            }

            if (!rows || rows.length === 0) break;

            await insertBatchWithIdentity(
              local,
              tableName,
              commonCols,
              rows,
              hasIdentity,
              insertChunkSize
            );

            copiedForTable += rows.length;
            lastPk = rows[rows.length - 1][localPkMeta.COLUMN_NAME];
            if (rows.length < fetchBatch) break;
          }
        } else {
          // Tablas con llave primaria compuesta (ej. UsuariosTiendas)
          const rows = await remote.$queryRawUnsafe(
            `SELECT ${selectColList} FROM [dbo].[${tableName}]`
          );
          if (rows && rows.length > 0) {
            await insertBatchWithIdentity(
              local,
              tableName,
              commonCols,
              rows,
              hasIdentity,
              insertChunkSize
            );
            copiedForTable = rows.length;
          }
        }

        totalRowsCopied += copiedForTable;
        console.log(
          `      [${String(idx + 1).padStart(2, "0")}/${models.length}] ${tableName}: ${copiedForTable} registro(s)`
        );
      }

      try {
        await local.$executeRawUnsafe(
          "EXEC sp_MSforeachtable 'ALTER TABLE ? WITH CHECK CHECK CONSTRAINT ALL'"
        );
      } catch (fkErr) {
        console.warn(
          "Aviso: Algunas relaciones previas no pasaron WITH CHECK; reactivando constraints en modo estandar...",
          fkErr.message
        );
        await local.$executeRawUnsafe(
          "EXEC sp_MSforeachtable 'ALTER TABLE ? CHECK CONSTRAINT ALL'"
        );
      }

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log("=========================================================");
      console.log(
        `Sincronizacion completada en ${elapsed}s. Total copiado: ${totalRowsCopied} registros.`
      );
      console.log("=========================================================");
    } finally {
      await local.$disconnect();
    }
  } finally {
    await remote.$disconnect();
  }
}

main().catch((err) => {
  console.error("\n[ERROR] Fallo la sincronizacion desde Contabo:");
  console.error(err?.message || err);
  process.exit(1);
});
