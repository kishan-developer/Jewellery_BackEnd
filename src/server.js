import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { seedSystemRoles } from './modules/roles/role.service.js';

await connectDatabase(env.mongodbUri);
await seedSystemRoles();

const server = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}/api/v1`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => disconnectDatabase().then(() => process.exit(0))));
}
