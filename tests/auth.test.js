import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PASSWORD, startApp } from './helpers.js';

let ctx;
before(async () => (ctx = await startApp()));
after(() => ctx.stop());

const refreshCookie = (response) => response.headers['set-cookie'].find((cookie) => cookie.startsWith('refreshToken=')).split(';')[0];
const customer = { name: 'Asha Rao', email: 'asha@example.com', password: PASSWORD };

test('registration creates a customer and never returns the password hash', async () => {
  const response = await ctx.api.post('/api/v1/auth/register').send(customer);
  assert.equal(response.status, 201);
  assert.equal(response.body.user.role.name, 'customer');
  assert.equal(response.body.user.passwordHash, undefined);
  assert.match(response.headers['set-cookie'].join(), /refreshToken=.*HttpOnly/);

  const duplicate = await ctx.api.post('/api/v1/auth/register').send(customer);
  assert.equal(duplicate.status, 409);
});

test('registration cannot choose a role', async () => {
  const response = await ctx.api
    .post('/api/v1/auth/register')
    .send({ ...customer, email: 'sneaky@example.com', role: 'admin', isActive: true });
  assert.equal(response.body.user.role.name, 'customer');
});

test('login rejects a wrong password and invalid input', async () => {
  const wrong = await ctx.api.post('/api/v1/auth/login').send({ email: customer.email, password: 'wrong-password' });
  assert.equal(wrong.status, 401);
  const unknown = await ctx.api.post('/api/v1/auth/login').send({ email: 'nobody@example.com', password: PASSWORD });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.body.error.message, wrong.body.error.message);
  const invalid = await ctx.api.post('/api/v1/auth/login').send({ email: { $ne: null }, password: PASSWORD });
  assert.equal(invalid.status, 422);
});

test('protected routes need a valid access token', async () => {
  assert.equal((await ctx.api.get('/api/v1/auth/me')).status, 401);
  assert.equal((await ctx.api.get('/api/v1/auth/me').set('Authorization', 'Bearer not-a-token')).status, 401);

  const { body } = await ctx.api.post('/api/v1/auth/login').send(customer);
  const me = await ctx.api.get('/api/v1/auth/me').set('Authorization', `Bearer ${body.accessToken}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.email, customer.email);
});

test('refresh tokens rotate, and reusing an old one ends every session', async () => {
  const login = await ctx.api.post('/api/v1/auth/login').send(customer);
  const first = refreshCookie(login);

  const refreshed = await ctx.api.post('/api/v1/auth/refresh').set('Cookie', first);
  assert.equal(refreshed.status, 200);
  assert.ok(refreshed.body.accessToken);
  const second = refreshCookie(refreshed);
  assert.notEqual(second, first);

  assert.equal((await ctx.api.post('/api/v1/auth/refresh').set('Cookie', first)).status, 401);
  assert.equal((await ctx.api.post('/api/v1/auth/refresh').set('Cookie', second)).status, 401);
});

test('logout revokes the refresh token', async () => {
  const cookie = refreshCookie(await ctx.api.post('/api/v1/auth/login').send(customer));
  assert.equal((await ctx.api.post('/api/v1/auth/logout').set('Cookie', cookie)).status, 204);
  assert.equal((await ctx.api.post('/api/v1/auth/refresh').set('Cookie', cookie)).status, 401);
});

test('permissions are enforced by the API', async () => {
  const [admin, manager, shopper] = await Promise.all([ctx.as('admin'), ctx.as('manager'), ctx.as('customer')]);

  assert.equal((await shopper.get('/users')).status, 403);
  assert.equal((await manager.get('/users')).status, 200);
  assert.equal((await manager.post('/users', {})).status, 403);
  assert.equal((await admin.get('/users')).status, 200);
});

test('a user cannot grant more access than they hold', async () => {
  const admin = await ctx.as('admin');
  const roles = (await admin.get('/roles')).body.items;
  const adminRole = roles.find((role) => role.name === 'admin');

  const created = await admin.post('/roles', {
    name: 'user-admin',
    label: 'User Admin',
    permissions: ['users.read', 'users.create', 'users.update', 'users.delete', 'roles.manage'],
  });
  assert.equal(created.status, 201);
  const userAdmin = await ctx.as('user-admin');

  const escalate = await userAdmin.post('/users', {
    name: 'Fake Admin',
    email: 'fake-admin@example.com',
    password: PASSWORD,
    role: adminRole._id,
  });
  assert.equal(escalate.status, 403);
  assert.equal((await userAdmin.patch(`/users/${admin.user.id}`, { password: 'new-password-123' })).status, 403);
  assert.equal((await userAdmin.patch(`/roles/${created.body._id}`, { permissions: ['audit.read'] })).status, 403);
  assert.equal((await userAdmin.patch(`/roles/${adminRole._id}`, { permissions: [] })).status, 403);
});

test('deactivating a user ends their access immediately', async () => {
  const [admin, manager] = await Promise.all([ctx.as('admin'), ctx.as('manager')]);
  assert.equal((await manager.get('/auth/me')).status, 200);
  assert.equal((await admin.patch(`/users/${manager.user.id}`, { isActive: false })).status, 200);
  assert.equal((await manager.get('/auth/me')).status, 401);
  assert.equal((await ctx.api.post('/api/v1/auth/login').send({ email: manager.email, password: PASSWORD })).status, 401);
});
