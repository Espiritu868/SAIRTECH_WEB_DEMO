const fs = require('fs');

function extractKnijico() {
  const data = fs.readFileSync('C:\\SAIRTECH_SYSTEM_WEB\\bd\\2_DML_Migracion_Datos.sql', 'utf8');
  const lines = data.split('\n');
  
  let knijicoSql = [];
  
  for (const line of lines) {
    if (line.toLowerCase().includes('lotes_knijico') || line.toLowerCase().includes('pantallas_knijico')) {
      knijicoSql.push(line);
    }
  }
  
  fs.writeFileSync('C:\\SAIRTECH_SYSTEM_WEB\\bd\\knijico_inserts2.sql', knijicoSql.join('\n'));
  console.log("Extraction complete for 2_DML. Found " + knijicoSql.length + " lines.");
}

extractKnijico();
