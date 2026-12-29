import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.js';

let ctx;
let admin;
let category;
let branchA;
let branchB;
let showroom;
let vault;
let otherBranchStore;
let nextSku = 1;

const productData = (overrides) => ({
  name: 'Aria Solitaire Ring',
  sku: `RING-${nextSku++}`,
  category: category._id,
  metalType: 'gold',
  purity: '22K',
  grossWeight: 10.5,
  netWeight: 10,
  makingCharge: { type: 'percentage', value: 10 },
  stoneCharges: 2000,
  purchaseCost: 50000,
  ...overrides,
});

const createProduct = async (overrides) => (await admin.post('/products', productData(overrides))).body;
const stockOf = async (product) =>
  (await admin.get(`/inventory/stock?product=${product._id}`)).body.items.map((item) => [item.warehouse.code, item.quantity]);

before(async () => {
  ctx = await startApp();
  admin = await ctx.as('admin');
  category = (await admin.post('/categories', { name: 'Rings', slug: 'rings' })).body;
  branchA = (await admin.post('/branches', { name: 'Main', code: 'MAIN' })).body;
  branchB = (await admin.post('/branches', { name: 'Second', code: 'SECOND' })).body;
  showroom = (await admin.post('/warehouses', { name: 'Showroom', code: 'A-SHOW', branch: branchA._id })).body;
  vault = (await admin.post('/warehouses', { name: 'Vault', code: 'A-VAULT', branch: branchA._id, type: 'vault' })).body;
  otherBranchStore = (await admin.post('/warehouses', { name: 'Second Store', code: 'B-SHOW', branch: branchB._id })).body;
});
after(() => ctx.stop());

test('only permitted users can create products, and input is validated', async () => {
  const shopper = await ctx.as('customer');
  assert.equal((await ctx.api.post('/api/v1/products').send(productData())).status, 401);
  assert.equal((await shopper.post('/products', productData())).status, 403);
  assert.equal((await admin.post('/products', productData({ netWeight: 11 }))).status, 422);
  assert.equal((await admin.post('/products', productData({ purity: '21K' }))).status, 422);
  assert.equal((await admin.post('/products', productData({ grossWeight: 'heavy' }))).status, 422);

  const created = await admin.post('/products', productData({ sku: 'ring-unique' }));
  assert.equal(created.status, 201);
  assert.equal(created.body.sku, 'RING-UNIQUE');
  assert.equal(created.body.barcode, 'RING-UNIQUE');
  assert.equal(created.body.purityPercentage, 91.6);
  assert.equal((await admin.post('/products', productData({ sku: 'RING-UNIQUE' }))).status, 409);
});

test('price follows the current metal rate, and rate history is kept', async () => {
  const product = await createProduct();
  assert.equal(product.price, null);

  assert.equal((await admin.post('/metal-rates', { metal: 'gold', ratePerGram: 5800 })).status, 201);
  assert.equal((await admin.post('/metal-rates', { metal: 'gold', ratePerGram: 6000 })).status, 201);

  const current = await ctx.api.get('/api/v1/metal-rates');
  assert.deepEqual(current.body.items.map((rate) => [rate.metal, rate.ratePerGram]), [['gold', 6000]]);

  const priced = await ctx.api.get(`/api/v1/products/${product._id}`);
  assert.equal(priced.body.price.metalValue, 54960);
  assert.equal(priced.body.price.total, 64329.68);

  const history = await admin.get('/metal-rates/history?metal=gold');
  assert.deepEqual(history.body.items.map((rate) => rate.ratePerGram), [6000, 5800]);

  const shopper = await ctx.as('customer');
  assert.equal((await shopper.post('/metal-rates', { metal: 'gold', ratePerGram: 1 })).status, 403);
  assert.equal((await shopper.get('/metal-rates/history')).status, 403);
});

test('purchase cost is hidden from the public and customers', async () => {
  const product = await createProduct();
  const shopper = await ctx.as('customer');

  assert.equal((await admin.get(`/products/${product._id}`)).body.purchaseCost, 50000);
  assert.equal((await ctx.api.get(`/api/v1/products/${product._id}`)).body.purchaseCost, undefined);
  assert.equal((await shopper.get(`/products/lookup/${product.sku}`)).body.purchaseCost, undefined);
  const listed = (await ctx.api.get('/api/v1/products')).body.items;
  assert.ok(listed.length > 0);
  assert.ok(listed.every((item) => item.purchaseCost === undefined));
});

test('inactive products are hidden from the public', async () => {
  const product = await createProduct();
  await admin.patch(`/products/${product._id}`, { isActive: false });
  assert.equal((await ctx.api.get(`/api/v1/products/${product._id}`)).status, 404);
  assert.equal((await ctx.api.get('/api/v1/products?includeInactive=true')).body.items.some((item) => item._id === product._id), false);
  assert.equal((await admin.get('/products?includeInactive=true')).body.items.some((item) => item._id === product._id), true);
});

test('a single piece can only be in stock once and cannot be sold twice', async () => {
  const piece = await createProduct();
  const entry = { product: piece._id, warehouse: showroom._id, quantity: 1 };

  assert.equal((await admin.post('/inventory/stock-in', { ...entry, quantity: 2 })).status, 409);
  assert.equal((await admin.post('/inventory/stock-in', entry)).status, 201);
  assert.equal((await admin.post('/inventory/stock-in', entry)).status, 409);
  assert.equal((await admin.post('/inventory/stock-in', { ...entry, warehouse: vault._id })).status, 409);

  const out = await Promise.all([admin.post('/inventory/stock-out', entry), admin.post('/inventory/stock-out', entry)]);
  assert.deepEqual(out.map((response) => response.status).sort(), [201, 409]);
  assert.deepEqual(await stockOf(piece), []);
});

test('concurrent stock-ins of one piece cannot both succeed', async () => {
  const piece = await createProduct();
  const responses = await Promise.all(
    [showroom, vault].map((warehouse) =>
      admin.post('/inventory/stock-in', { product: piece._id, warehouse: warehouse._id, quantity: 1 }),
    ),
  );
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  assert.equal((await stockOf(piece)).length, 1);
});

test('concurrent stock-outs never oversell quantity stock', async () => {
  const chain = await createProduct({ trackingType: 'quantity' });
  const entry = { product: chain._id, warehouse: showroom._id };
  await admin.post('/inventory/stock-in', { ...entry, quantity: 5 });

  const responses = await Promise.all(
    Array.from({ length: 12 }, () => admin.post('/inventory/stock-out', { ...entry, quantity: 1 })),
  );
  const statuses = responses.map((response) => response.status);
  assert.equal(statuses.filter((status) => status === 201).length, 5);
  assert.equal(statuses.filter((status) => status === 409).length, 7);
  assert.deepEqual(await stockOf(chain), []);

  const movements = (await admin.get(`/inventory/movements?product=${chain._id}&limit=100`)).body.items;
  assert.equal(movements.length, 6);
  assert.equal(movements.reduce((total, movement) => total + movement.quantity, 0), 0);
});

test('a transfer moves stock atomically and writes both ledger rows', async () => {
  const chain = await createProduct({ trackingType: 'quantity' });
  await admin.post('/inventory/stock-in', { product: chain._id, warehouse: showroom._id, quantity: 4 });
  const move = { product: chain._id, fromWarehouse: showroom._id, toWarehouse: vault._id };

  const done = await admin.post('/inventory/transfers', { ...move, quantity: 3 });
  assert.equal(done.status, 201);
  assert.deepEqual(done.body.movements.map((movement) => [movement.type, movement.quantity, movement.balanceAfter]), [
    ['transfer-out', -3, 1],
    ['transfer-in', 3, 3],
  ]);
  assert.deepEqual((await stockOf(chain)).sort(), [['A-SHOW', 1], ['A-VAULT', 3]]);

  assert.equal((await admin.post('/inventory/transfers', { ...move, quantity: 2 })).status, 409);
  assert.equal((await admin.post('/inventory/transfers', { ...move, toWarehouse: showroom._id, quantity: 1 })).status, 422);
  assert.deepEqual((await stockOf(chain)).sort(), [['A-SHOW', 1], ['A-VAULT', 3]]);
  assert.equal((await admin.get(`/inventory/movements?product=${chain._id}`)).body.total, 3);
});

test('manual adjustments need a reason and are written to the audit log', async () => {
  const chain = await createProduct({ trackingType: 'quantity' });
  const target = { product: chain._id, warehouse: showroom._id };
  await admin.post('/inventory/stock-in', { ...target, quantity: 10 });

  assert.equal((await admin.post('/inventory/adjustments', { ...target, quantity: 8 })).status, 422);
  const adjusted = await admin.post('/inventory/adjustments', { ...target, quantity: 8, reason: 'Physical count' });
  assert.equal(adjusted.status, 201);
  assert.equal(adjusted.body.movement.quantity, -2);
  assert.equal(adjusted.body.stock.quantity, 8);

  const logs = (await admin.get(`/audit-logs?entity=stock&entityId=${adjusted.body.stock._id}`)).body.items;
  assert.equal(logs.length, 1);
  assert.deepEqual([logs[0].action, logs[0].before.quantity, logs[0].after.quantity], ['stock.adjust', 10, 8]);
});

test('staff only see and change stock in their own branch', async () => {
  const manager = await ctx.as('manager', branchB._id);
  const chain = await createProduct({ trackingType: 'quantity' });
  await admin.post('/inventory/stock-in', { product: chain._id, warehouse: showroom._id, quantity: 2 });
  await admin.post('/inventory/stock-in', { product: chain._id, warehouse: otherBranchStore._id, quantity: 7 });

  const visible = (await manager.get(`/inventory/stock?product=${chain._id}`)).body.items;
  assert.deepEqual(visible.map((item) => [item.warehouse.code, item.quantity]), [['B-SHOW', 7]]);
  assert.deepEqual((await manager.get('/warehouses')).body.items.map((warehouse) => warehouse.code), ['B-SHOW']);
  assert.equal((await manager.get(`/inventory/stock?branch=${branchA._id}`)).status, 403);

  const inOtherBranch = { product: chain._id, warehouse: showroom._id, quantity: 1 };
  assert.equal((await manager.post('/inventory/stock-in', inOtherBranch)).status, 403);
  assert.equal((await manager.post('/inventory/stock-out', inOtherBranch)).status, 403);
  assert.equal(
    (await manager.post('/inventory/transfers', { product: chain._id, fromWarehouse: showroom._id, toWarehouse: otherBranchStore._id, quantity: 1 })).status,
    403,
  );
  assert.equal((await manager.post('/inventory/stock-out', { ...inOtherBranch, warehouse: otherBranchStore._id })).status, 201);

  const shopper = await ctx.as('customer');
  assert.equal((await shopper.get('/inventory/stock')).status, 403);
});

test('a product with stock cannot be deleted unless force=true clears remaining stock', async () => {
  const piece = await createProduct();
  await admin.post('/inventory/stock-in', { product: piece._id, warehouse: showroom._id, quantity: 1 });
  assert.equal((await admin.delete(`/products/${piece._id}`)).status, 409);
  await admin.post('/inventory/stock-out', { product: piece._id, warehouse: showroom._id, quantity: 1 });
  assert.equal((await admin.delete(`/products/${piece._id}`)).status, 204);
  assert.equal((await admin.get(`/products/${piece._id}`)).status, 404);

  const stockedPiece = await createProduct();
  await admin.post('/inventory/stock-in', { product: stockedPiece._id, warehouse: showroom._id, quantity: 1 });
  assert.equal((await admin.delete(`/products/${stockedPiece._id}?force=true`)).status, 204);
  assert.equal((await admin.get(`/products/${stockedPiece._id}`)).status, 404);
});
