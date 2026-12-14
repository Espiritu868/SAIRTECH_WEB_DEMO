const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const usuarios = await prisma.usuarios.findMany({ select: { usuario: true, rol: true, password_hash: true } });
  console.log(usuarios);
}
main().finally(() => prisma.$disconnect());
