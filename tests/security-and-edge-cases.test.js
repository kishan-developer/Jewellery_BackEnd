import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startApp } from './helpers.js';

describe('senior QA audit: security, RBAC isolation, order integrity & concurrency', () => {
  let ctx;
  let admin;
  let managerA;
  let managerB;
  let customer;
  let branchA;
  let branchB;
  let warehouseA;
  let warehouseB;
  let category;
  let qtyProduct;
  let pieceProduct;

  before(async () => {
    ctx = await startApp();
    admin = await ctx.as('admin');
    branchA = (await admin.post('/branches', { name: 'Hazratganj Branch', code: 'LKO-A' })).body;
    branchB = (await admin.post('/branches', { name: 'Gomti Nagar Branch', code: 'LKO-B' })).body;
    warehouseA = (
      await admin.post('/warehouses', { name: 'Vault A', code: 'VA-1', branch: branchA._id, type: 'showroom' })
    ).body;
    warehouseB = (
      await admin.post('/warehouses', { name: 'Vault B', code: 'VB-1', branch: branchB._id, type: 'showroom' })
    ).body;
    category = (await admin.post('/categories', { name: 'Necklaces', slug: 'necklaces' })).body;

    managerA = await ctx.as('manager', branchA._id);
    managerB = await ctx.as('manager', branchB._id);
    customer = await ctx.as('customer');

    await admin.post('/metal-rates/carat-rates', {
      gold24kPer10g: 120000,
      gold18kPer10g: 90000,
      gold14kPer10g: 70000,
    });

    qtyProduct = (
      await admin.post('/products', {
        name: 'Gold Coin Pendant',
        sku: 'QA-QTY-01',
        category: category._id,
        metalType: 'gold',
        purity: '24K',
        grossWeight: 5.2,
        netWeight: 5,
        makingCharge: { type: 'percentage', value: 10 },
        gstRate: 3,
        trackingType: 'quantity',
      })
    ).body;

    pieceProduct = (
      await admin.post('/products', {
        name: 'Unique Bridal Choker',
        sku: 'QA-PCE-01',
        category: category._id,
        metalType: 'gold',
        purity: '24K',
        grossWeight: 32,
        netWeight: 30,
        makingCharge: { type: 'percentage', value: 12 },
        gstRate: 3,
        trackingType: 'piece',
      })
    ).body;

    await admin.post('/inventory/stock-in', { product: qtyProduct._id, warehouse: warehouseA._id, quantity: 4 });
    await admin.post('/inventory/stock-in', { product: pieceProduct._id, warehouse: warehouseB._id, quantity: 1 });
  });

  after(() => ctx.stop());

  test('POS channel is removed and customers cannot spoof branch, warehouse, or Paid status', async () => {
    const posRejected = await customer.post('/orders', {
      channel: 'pos',
      customerName: 'Sneaky Buyer',
      items: [{ product: qtyProduct._id, quantity: 1 }],
    });
    assert.equal(posRejected.status, 422);
    assert.equal(posRejected.body.success, false);

    const warehouseSpoof = await customer.post('/orders', {
      customerName: 'Sneaky Buyer',
      warehouse: warehouseA._id,
      items: [{ product: qtyProduct._id, quantity: 1 }],
    });
    assert.equal(warehouseSpoof.status, 403);

    // Valid online customer order forces channel=online and paymentStatus=Pending even if Paid was sent
    const validOnline = await customer.post('/orders', {
      customerName: 'Aarav Shah',
      paymentStatus: 'Paid',
      items: [{ product: qtyProduct._id, quantity: 1 }],
    });
    assert.equal(validOnline.status, 201);
    assert.equal(validOnline.body.channel, 'online');
    assert.equal(validOnline.body.paymentStatus, 'Pending');

    // Customer cannot update order status or access admin-only modules
    assert.equal((await customer.patch(`/orders/${validOnline.body._id}/status`, { status: 'Delivered' })).status, 403);
    assert.equal((await customer.get('/analytics/overview')).status, 403);
    assert.equal((await customer.get('/notifications')).status, 403);
    assert.equal((await customer.patch('/settings', { city: 'Fake' })).status, 403);
  });

  test('duplicate order lines merge, single-piece qty > 1 is blocked, and cancellation restores stock', async () => {
    // Ordering qty 2 on a single-piece item fails
    const invalidPieceQty = await managerB.post('/orders', {
      channel: 'online',
      customerName: 'Bride Family',
      warehouse: warehouseB._id,
      items: [
        { product: pieceProduct._id, quantity: 1 },
        { product: pieceProduct._id, quantity: 1 },
      ],
    });
    assert.equal(invalidPieceQty.status, 409);
    assert.match(invalidPieceQty.body.message, /unique single-piece/i);

    // Duplicate lines for quantity product merge cleanly into 1 line with quantity 2
    const mergedOrder = await managerA.post('/orders', {
      channel: 'online',
      customerName: 'Rohan Gupta',
      warehouse: warehouseA._id,
      items: [
        { product: qtyProduct._id, quantity: 1 },
        { product: qtyProduct._id, quantity: 1 },
      ],
    });
    assert.equal(mergedOrder.status, 201);
    assert.equal(mergedOrder.body.lines.length, 1);
    assert.equal(mergedOrder.body.lines[0].quantity, 2);

    // Stock went 4 -> 2
    const afterSaleStock = await managerA.get(`/inventory/stock?product=${qtyProduct._id}`);
    assert.equal(afterSaleStock.body.items[0].quantity, 2);

    // Cancelling the order restores stock 2 -> 4 and marks paymentStatus Refunded
    const cancelled = await managerA.patch(`/orders/${mergedOrder.body._id}/status`, { status: 'Cancelled' });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'Cancelled');
    assert.equal(cancelled.body.paymentStatus, 'Refunded');

    const restoredStock = await managerA.get(`/inventory/stock?product=${qtyProduct._id}`);
    assert.equal(restoredStock.body.items[0].quantity, 4);

    // Terminal order status cannot be reopened
    const reopen = await managerA.patch(`/orders/${mergedOrder.body._id}/status`, { status: 'Delivered' });
    assert.equal(reopen.status, 409);
    assert.match(reopen.body.message, /Cannot change order status from Cancelled to Delivered/i);
  });

  test('branch isolation holds across orders and notifications (no cross-branch IDOR)', async () => {
    const branchBOrder = await managerB.post('/orders', {
      channel: 'online',
      customerName: 'Branch B Buyer',
      warehouse: warehouseB._id,
      items: [{ product: pieceProduct._id, quantity: 1 }],
    });
    assert.equal(branchBOrder.status, 201);

    // Manager A cannot access or modify Branch B's order
    assert.equal((await managerA.get(`/orders/${branchBOrder.body._id}`)).status, 404);
    assert.equal((await managerA.patch(`/orders/${branchBOrder.body._id}/status`, { status: 'Delivered' })).status, 404);

    // Manager A cannot create order deducting from Branch B's warehouse
    const crossBranchOrder = await managerA.post('/orders', {
      channel: 'online',
      customerName: 'Cross Branch',
      warehouse: warehouseB._id,
      items: [{ product: qtyProduct._id, quantity: 1 }],
    });
    assert.equal(crossBranchOrder.status, 403);

    // Manager A's notifications list does not leak Branch B's order notifications
    const notifA = await managerA.get('/notifications');
    const notifB = await managerB.get('/notifications');
    const bNotif = notifB.body.items.find((n) => n.title.includes(branchBOrder.body.invoiceNumber));
    assert.ok(bNotif);
    assert.equal(
      notifA.body.items.some((n) => n._id === bNotif._id),
      false,
    );
    // Manager A cannot mark Branch B's notification as read
    assert.equal((await managerA.patch(`/notifications/${bNotif._id}/read`, { unread: false })).status, 404);
  });

  test('concurrent orders never oversell vault stock', async () => {
    // Vault A currently has 4 units of qtyProduct; fire 3 concurrent orders for 2 units each (6 requested > 4 available)
    const results = await Promise.all(
      [1, 2, 3].map((n) =>
        managerA.post('/orders', {
          channel: 'online',
          customerName: `Concurrent Buyer ${n}`,
          warehouse: warehouseA._id,
          items: [{ product: qtyProduct._id, quantity: 2 }],
        }),
      ),
    );
    const created = results.filter((r) => r.status === 201);
    const rejected = results.filter((r) => r.status === 409);
    assert.equal(created.length, 2);
    assert.equal(rejected.length, 1);

    // Stock is now exactly 0 (listed stock filters quantity > 0, so items should be empty)
    const finalStock = await managerA.get(`/inventory/stock?product=${qtyProduct._id}`);
    assert.equal(finalStock.body.items.length, 0);
  });

  test('XSS banner href, malformed JSON, unknown routes & health probe behave safely', async () => {
    const xssBanner = await admin.post('/banners', {
      title: 'XSS Attempt',
      href: 'javascript:alert(1)',
    });
    assert.equal(xssBanner.status, 422);
    assert.equal(xssBanner.body.error.code, 'VALIDATION_ERROR');

    const malformed = await ctx.api
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": invalid json');
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.success, false);
    assert.equal(malformed.body.error.code, 'MALFORMED_JSON');

    const missing = await ctx.api.get('/api/v1/does-not-exist');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.success, false);
    assert.equal(missing.body.error.code, 'NOT_FOUND');

    const health = await ctx.api.get('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.db, 'connected');
  });
});
