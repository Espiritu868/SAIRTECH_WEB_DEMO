const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const tiposSql = "SET IDENTITY_INSERT [dbo].[Tipos_Equipo] ON; insert into tipos_equipo(id_tipo,nombre_tipo) values (1,'Smartphones'),(2,'Computadoras'),(3,'Consolas'),(4,'Tablets'),(5,'Smartwatches'),(6,'Audio'),(7,'Impresoras'); SET IDENTITY_INSERT [dbo].[Tipos_Equipo] OFF;";
  
  const marcasSql = "SET IDENTITY_INSERT [dbo].[Marcas] ON; insert into marcas(id_marca,nombre_marca,id_tipo) values (1,'Apple',1),(2,'Samsung',1),(3,'Huawei',1),(4,'Xiaomi',1),(5,'Motorola',1),(6,'Tecno',1),(7,'Infinix',1),(8,'BLU',1),(9,'Sky',1),(10,'LG',1),(11,'Sony',1),(12,'ZTE',1),(13,'Alcatel',1),(14,'Google',1),(15,'Honor',1),(16,'Otros',1),(17,'Dell',2),(18,'HP',2),(19,'Acer',2),(20,'Asus',2),(21,'Lenovo',2),(22,'MSI',2),(23,'Apple',2),(24,'Toshiba',2),(25,'Gateway',2),(26,'Sony Vaio',2),(27,'Microsoft Surface',2),(28,'Alienware',2),(29,'Gigabyte',2),(30,'Otros',2),(31,'Sony (PlayStation)',3),(32,'Microsoft (Xbox)',3),(33,'Nintendo',3),(34,'Sega',3),(35,'Atari',3),(36,'Valve (Steam Deck)',3),(37,'Asus (ROG Ally)',3),(38,'Otros',3),(39,'Apple (iPad)',4),(40,'Samsung (Galaxy Tab)',4),(41,'Amazon (Fire)',4),(42,'Lenovo',4),(43,'Huawei',4),(44,'Alcatel',4),(45,'Otros',4),(46,'Apple Watch',5),(47,'Samsung Gear',5),(48,'Huawei',5),(49,'Garmin',5),(50,'Fitbit',5),(51,'Amazfit',5),(52,'Xiaomi',5),(53,'Otros',5),(54,'JBL',6),(55,'Bose',6),(56,'Sony',6),(57,'Beats',6),(58,'Skullcandy',6),(59,'Pioneer',6),(60,'Sennheiser',6),(61,'Logitech',6),(62,'Otros',6),(63,'Epson',7),(64,'Canon',7),(65,'HP',7),(66,'Brother',7),(67,'Lexmark',7),(68,'Otros',7); SET IDENTITY_INSERT [dbo].[Marcas] OFF;";

  try {
    console.log('Insertando Tipos...');
    await prisma.$executeRawUnsafe(tiposSql);
    console.log('Tipos OK');
  } catch (e) { console.error('Error en Tipos:', e); }

  try {
    console.log('Insertando Marcas...');
    await prisma.$executeRawUnsafe(marcasSql);
    console.log('Marcas OK');
  } catch (e) { console.error('Error en Marcas:', e); }
}

main().then(() => prisma.$disconnect());
