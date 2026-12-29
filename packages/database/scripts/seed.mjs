import { createDbClient, seedDominicanParameters } from '../dist/index.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error(
    'Error: DATABASE_URL no está definida. Configura .env o exporta DATABASE_URL antes de ejecutar db:seed.',
  );
  process.exit(1);
}

const client = createDbClient(databaseUrl);
try {
  await seedDominicanParameters(client.db);
  console.log('Semillas normativas de República Dominicana aplicadas correctamente.');
} finally {
  await client.close();
}
