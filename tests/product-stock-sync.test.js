import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.js';

let ctx;
let admin;
let managerNoBranch;
let category;

before(async () => {
  ctx = await startApp();
  admin = await ctx.as('admin');
  managerNoBranch = await ctx.as('manager');
  category = (await admin.post('/categories', { name: 'Necklaces', slug: 'necklaces' })).body;
});

after(() => ctx.stop());

test('product create and update persist stockQty cleanly and return it for admin and manager', async () => {
  // Even without manually seeding Branch/Warehouse first, setting stockQty on create creates & returns vault stock
  const created = await admin.post('/products', {
    name: 'Swarna Gold Chain',
    sku: 'STK-CHK-1',
    category: category._id,
    metalType: 'gold',
    purity: '22K',
    grossWeight: 8.5,
    netWeight: 8.2,
    makingCharge: { type: 'percentage', value: 10 },
    stockQty: 7,
  });

  assert.equal(created.status, 201);
  assert.equal(created.body.stockQty, 7);

  // Manager with no branch assigned sees the created product and its stockQty = 7
  const listAsManager = await managerNoBranch.get('/products?includeInactive=true');
  assert.equal(listAsManager.status, 200);
  const found = listAsManager.body.items.find((p) => p._id === created.body._id);
  assert.ok(found);
  assert.equal(found.stockQty, 7);

  // Updating stockQty directly via PATCH /products/:id adjusts vault stock cleanly
  const updated = await managerNoBranch.patch(`/products/${created.body._id}`, {
    stockQty: 12,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.stockQty, 12);

  // Verify via GET /products/:id as admin
  const fetched = await admin.get(`/products/${created.body._id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.stockQty, 12);
});
