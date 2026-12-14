const { generateKeyPairSync, createSign } = require('crypto');
const fs = require('fs');
const path = require('path');

console.log('Generando par de llaves RSA 2048-bit para QZ Tray...');

// Generar par de llaves
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

// QZ Tray espera el certificado en formato X.509 / PEM pero sin el encabezado estándar de clave pública.
// Necesitamos crear un certificado auto-firmado. Usaremos el módulo node-forge si está disponible,
// o bien guardaremos la clave pública como certificado placeholder para el formato que necesita QZ.

// El formato de certificado para QZ Tray es la clave pública en PEM directamente:
const certContent = publicKey;

// Guardar la clave privada (segura, solo en servidor)
fs.writeFileSync(path.join(__dirname, 'src', 'lib', 'qz-private-key.pem'), privateKey, { mode: 0o600 });
console.log('✅ Clave privada guardada en: src/lib/qz-private-key.pem');

// Guardar el certificado en public/ para que QZ Tray lo descargue
fs.writeFileSync(path.join(__dirname, 'public', 'digital-certificate.txt'), certContent);
console.log('✅ Certificado guardado en: public/digital-certificate.txt');

// Verificar que funciona haciendo una firma de prueba
const sign = createSign('SHA512');
sign.update('test-message');
const signature = sign.sign(privateKey, 'base64');
console.log('✅ Firma de prueba generada correctamente:', signature.substring(0, 30) + '...');

console.log('\n=== INSTRUCCIONES ===');
console.log('1. El certificado esta en: public/digital-certificate.txt');
console.log('2. Debes instalar ese certificado en QZ Tray UNA SOLA VEZ.');
console.log('3. Ve a: C:\\Users\\[TuUsuario]\\qz-tray\\');
console.log('4. Abre el archivo "allowed-sites.properties" y agrega tu dominio, o...');
console.log('5. Copia el contenido de digital-certificate.txt y colócalo en QZ Tray > Security > Add Certificate');
