import 'dotenv/config';
import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { seedSystemRoles } from './modules/roles/role.service.js';

if (!process.env.MONGODB_URI) {
  throw new Error('Missing MONGODB_URI in .env file');
}
if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
  throw new Error('Missing or short JWT_ACCESS_SECRET (min 32 chars) in .env file');
}

const port = Number(process.env.PORT ?? 4000);

await connectDatabase(process.env.MONGODB_URI);
await seedSystemRoles();

const server = app.listen(port, () => console.log(`API listening on http://localhost:${port}/api/v1`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => disconnectDatabase().then(() => process.exit(0))));
}
