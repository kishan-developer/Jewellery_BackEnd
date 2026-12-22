import dotenv from 'dotenv';

dotenv.config({ path: new URL('../.env', import.meta.url) });

if (!process.env.MONGODB_URI) {
  throw new Error('Missing MONGODB_URI in .env file');
}
if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
  throw new Error('Missing or short JWT_ACCESS_SECRET (min 32 chars) in .env file');
}

const [{ app }, { connectDatabase, disconnectDatabase }, { seedSystemRoles }] = await Promise.all([
  import('./app.js'),
  import('./config/database.js'),
  import('./modules/roles/role.service.js'),
]);

const port = Number(process.env.PORT ?? 4000);

await connectDatabase(process.env.MONGODB_URI);
await seedSystemRoles();

const server = app.listen(port, () => console.log(`API listening on http://localhost:${port}/api/v1`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => disconnectDatabase().then(() => process.exit(0))));
}
