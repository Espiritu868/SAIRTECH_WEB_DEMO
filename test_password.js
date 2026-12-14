const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = new PrismaClient();

async function main() {
  const pin = '198412';
  const usuarios = await prisma.usuarios.findMany();
  
  for (const u of usuarios) {
    if (!u.password_hash) continue;
    
    const isBcrypt = u.password_hash.startsWith('$2b$') || u.password_hash.startsWith('$2a$');
    if (isBcrypt) {
      if (bcrypt.compareSync(pin, u.password_hash)) {
        console.log('MATCH BCRYPT:', u.usuario, u.rol);
      }
    } else {
      // Could be sha256 or md5
      const md5 = crypto.createHash('md5').update(pin).digest('hex');
      const sha256 = crypto.createHash('sha256').update(pin).digest('hex');
      if (u.password_hash === md5) console.log('MATCH MD5:', u.usuario, u.rol);
      if (u.password_hash === sha256) console.log('MATCH SHA256:', u.usuario, u.rol);
    }
  }
}
main().finally(() => prisma.$disconnect());
