const forge = require('node-forge');
const fs = require('fs');

console.log("Generating RSA 2048 key pair (this may take a moment)...");
forge.pki.rsa.generateKeyPair({ bits: 2048, workers: 2 }, function(err, keypair) {
  if (err) {
    console.error("Error generating keys:", err);
    return;
  }
  
  console.log("Keys generated successfully. Creating self-signed certificate...");
  
  const cert = forge.pki.createCertificate();
  cert.publicKey = keypair.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date();
  cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 10); // 10 years validity

  const attrs = [
    { name: 'commonName', value: 'caesolutions.tech' },
    { name: 'countryName', value: 'HN' },
    { shortName: 'ST', value: 'Atlantida' },
    { name: 'localityName', value: 'La Ceiba' },
    { name: 'organizationName', value: 'SairTech' },
    { shortName: 'OU', value: 'SairTech Nube' }
  ];
  
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keypair.privateKey, forge.md.sha256.create());

  const pemPriv = forge.pki.privateKeyToPem(keypair.privateKey);
  const pemCert = forge.pki.certificateToPem(cert);

  fs.writeFileSync('private-key.pem', pemPriv);
  fs.writeFileSync('public/qz-cert.txt', pemCert);

  console.log("Keys generated and saved!");
  console.log("- Private Key: private-key.pem");
  console.log("- Public Certificate: public/qz-cert.txt");
});
