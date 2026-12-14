const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const PROJECT_DIR = path.resolve(__dirname, "..");
const BUILD_ID_PATH = path.join(PROJECT_DIR, ".next", "BUILD_ID");
const REQUIRED_FILES_PATH = path.join(PROJECT_DIR, ".next", "required-server-files.json");

const WATCH_PATHS = [
  path.join(PROJECT_DIR, "src"),
  path.join(PROJECT_DIR, "prisma", "schema.prisma"),
  path.join(PROJECT_DIR, "next.config.ts"),
  path.join(PROJECT_DIR, "package.json"),
];

function getNewestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return stat.mtimeMs;

  let maxMtime = stat.mtimeMs;
  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      const childMax = getNewestMtimeMs(full);
      if (childMax > maxMtime) maxMtime = childMax;
    } else if (entry.isFile()) {
      const mtime = fs.statSync(full).mtimeMs;
      if (mtime > maxMtime) maxMtime = mtime;
    }
  }
  return maxMtime;
}

function main() {
  const forceRebuild = process.argv.includes("--force");
  const hasProdBuild =
    fs.existsSync(BUILD_ID_PATH) && fs.existsSync(REQUIRED_FILES_PATH);

  let needsBuild = forceRebuild || !hasProdBuild;

  if (!needsBuild) {
    const buildMtime = fs.statSync(BUILD_ID_PATH).mtimeMs;
    let newestSourceMtime = 0;
    for (const p of WATCH_PATHS) {
      const m = getNewestMtimeMs(p);
      if (m > newestSourceMtime) newestSourceMtime = m;
    }
    if (newestSourceMtime > buildMtime) {
      needsBuild = true;
    }
  }

  if (needsBuild) {
    console.log("[BUILD] Se detectaron cambios o falta compilacion de produccion. Ejecutando npm run build...");
    execSync("npm.cmd run build", {
      cwd: PROJECT_DIR,
      stdio: "inherit",
    });
    console.log("[BUILD] Compilacion lista.");
  } else {
    console.log("[BUILD] Compilacion local al dia. Omitiendo rebuild para arranque instantaneo.");
  }
}

main();
