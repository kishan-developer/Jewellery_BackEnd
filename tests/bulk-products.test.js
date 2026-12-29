import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.js';

let ctx;
let admin;
let category;
let warehouse;

before(async () => {
  ctx = await startApp();
  admin = await ctx.as('admin');
  category = (await admin.post('/categories', { name: 'Earrings', slug: 'earrings' })).body;
  const branch = (await admin.post('/branches', { name: 'Main Branch', code: 'MAIN' })).body;
  warehouse = (await admin.post('/warehouses', { name: 'Main Vault', code: 'VAULT-1', branch: branch._id })).body;
  await admin.post('/metal-rates/carat-rates', {
    gold24kPer10g: 130550,
    gold18kPer10g: 97910,
    gold14kPer10g: 76150,
    city: 'Mumbai',
  });
});

after(() => ctx.stop());

test('bulk product import creates items with initial stock, fetches details via bulk-lookup, and handles skip/update', async () => {
  const shopper = await ctx.as('customer');
  assert.equal(
    (
      await shopper.post('/products/bulk', {
        items: [
          {
            name: 'Unauthorized Ring',
            sku: 'UNAUTH-1',
            category: category._id,
            metalType: 'gold',
            purity: '22K',
            grossWeight: 2.5,
            netWeight: 2.5,
            makingCharge: { type: 'percentage', value: 10 },
          },
        ],
      })
    ).status,
    403,
  );

  // 1. Create 2 products via bulk endpoint
  const firstBatch = await admin.post('/products/bulk', {
    warehouseId: warehouse._id,
    onDuplicateSku: 'skip',
    items: [
      {
        name: '14K Diamond Studs',
        sku: 'BULK-ER-14',
        category: category._id,
        metalType: 'gold',
        purity: '14K',
        grossWeight: 1.82,
        netWeight: 1.756,
        makingCharge: { type: 'percentage', value: 10 },
        stockQty: 3,
      },
      {
        name: '22K Gold Hoops',
        sku: 'BULK-ER-22',
        category: category._id,
        metalType: 'gold',
        purity: '22K',
        grossWeight: 4.5,
        netWeight: 4.5,
        makingCharge: { type: 'fixed', value: 2500 },
        stockQty: 1,
      },
    ],
  });

  assert.equal(firstBatch.status, 201);
  assert.equal(firstBatch.body.createdCount, 2);
  assert.equal(firstBatch.body.failedCount, 0);

  // 2. Fetch existing details via bulk-lookup
  const lookup = await admin.post('/products/bulk-lookup', {
    codes: ['bulk-er-14', 'BULK-ER-22', 'NON-EXISTENT-SKU'],
  });
  assert.equal(lookup.status, 200);
  assert.equal(lookup.body.foundCount, 2);
  const fetched14 = lookup.body.items.find((p) => p.sku === 'BULK-ER-14');
  assert.ok(fetched14);
  assert.equal(fetched14.netWeight, 1.756);
  assert.equal(fetched14.stockQty, 3);
  assert.equal(fetched14.category.slug, 'earrings');

  // 3. Skip existing & create new
  const skipBatch = await admin.post('/products/bulk', {
    onDuplicateSku: 'skip',
    items: [
      {
        name: 'Duplicate Should Skip',
        sku: 'BULK-ER-14',
        category: category._id,
        metalType: 'gold',
        purity: '14K',
        grossWeight: 1.82,
        netWeight: 1.756,
        makingCharge: { type: 'percentage', value: 10 },
      },
      {
        name: '18K Pearl Drops',
        sku: 'BULK-ER-18',
        category: category._id,
        metalType: 'gold',
        purity: '18K',
        grossWeight: 3.1,
        netWeight: 2.95,
        makingCharge: { type: 'percentage', value: 12 },
      },
    ],
  });
  assert.equal(skipBatch.status, 200);
  assert.equal(skipBatch.body.skippedCount, 1);
  assert.equal(skipBatch.body.createdCount, 1);

  // 4. Update existing SKU
  const updateBatch = await admin.post('/products/bulk', {
    onDuplicateSku: 'update',
    items: [
      {
        name: '14K Diamond Studs Updated',
        sku: 'BULK-ER-14',
        category: category._id,
        metalType: 'gold',
        purity: '14K',
        grossWeight: 1.85,
        netWeight: 1.756,
        makingCharge: { type: 'percentage', value: 11 },
      },
    ],
  });
  assert.equal(updateBatch.status, 200);
  assert.equal(updateBatch.body.updatedCount, 1);
  assert.equal(updateBatch.body.results[0].product.name, '14K Diamond Studs Updated');
});
