import { execSync } from 'node:child_process';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-only-secret-'.padEnd(48, 'x');
process.env.RATE_LIMIT_MAX = '100000';
process.env.AUTH_RATE_LIMIT_MAX = '100000';

// Reuse a locally installed mongod instead of downloading one, when there is one.
if (!process.env.MONGOMS_SYSTEM_BINARY) {
  try {
    process.env.MONGOMS_SYSTEM_BINARY = execSync('which mongod', { stdio: 'pipe' }).toString().trim();
    process.env.MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'false';
  } catch {}
}

export const PASSWORD = 'correct-horse-battery';

export async function startApp() {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replSet.getUri('jewellery-test');

  const { app } = await import('../src/app.js');
  const { connectDatabase, disconnectDatabase } = await import('../src/config/database.js');
  const { seedSystemRoles } = await import('../src/modules/roles/role.service.js');
  const { Role } = await import('../src/modules/roles/role.model.js');
  const { User } = await import('../src/modules/users/user.model.js');
  const { hashPassword } = await import('../src/modules/users/user.service.js');

  await connectDatabase(process.env.MONGODB_URI);
  await seedSystemRoles();
  const api = request(app);
  const passwordHash = await hashPassword(PASSWORD);

  // Creates a user with the given role directly in the database and returns a helper that sends requests as them.
  async function as(roleName, branch) {
    const role = await Role.findOne({ name: roleName });
    const email = `${roleName}-${Math.random().toString(36).slice(2)}@example.com`;
    const user = await User.create({ name: roleName, email, role: role._id, branch, passwordHash });
    const { body } = await api.post('/api/v1/auth/login').send({ email, password: PASSWORD });
    const send = (method) => (path, data) =>
      api[method](`/api/v1${path}`).set('Authorization', `Bearer ${body.accessToken}`).send(data);
    return { user, email, get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), delete: send('delete') };
  }

  return {
    api,
    as,
    stop: async () => {
      await disconnectDatabase();
      await replSet.stop();
    },
  };
}
