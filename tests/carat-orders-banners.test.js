import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startApp } from './helpers.js';

describe('carat-wise gold rates, auto-repricing, banners, orders & analytics', () => {
  let ctx;
  let admin;
  let manager;
  let customer;
  let branch;
  let warehouse;
  let category;
  let ring24k;
  let hoops18k;
  let studs14k;

  before(async () => {
    ctx = await startApp();
    admin = await ctx.as('admin');
    branch = (await admin.post('/branches', { name: 'Hazratganj Flagship', code: 'LKO-HZ' })).body;
    warehouse = (
      await admin.post('/warehouses', { name: 'Hazratganj Vault', code: 'HZ-V1', branch: branch._id, type: 'showroom' })
    ).body;
    category = (await admin.post('/categories', { name: 'Rings', slug: 'rings' })).body;

    manager = await ctx.as('manager', branch._id);
    customer = await ctx.as('customer');

    ring24k = (
      await admin.post('/products', {
        name: 'Aria Classic Gold Band',
        sku: 'DJ-24K-01',
        category: category._id,
        metalType: 'gold',
        purity: '24K',
        grossWeight: 5.5,
        netWeight: 5,
        makingCharge: { type: 'percentage', value: 10 },
        gstRate: 3,
        trackingType: 'quantity',
        isBestseller: true,
        images: ['/P1.jpeg'],
      })
    ).body;

    hoops18k = (
      await admin.post('/products', {
        name: 'Ivy Gold Hoops',
        sku: 'DJ-18K-01',
        category: category._id,
        metalType: 'gold',
        purity: '18K',
        grossWeight: 4.2,
        netWeight: 4,
        makingCharge: { type: 'percentage', value: 10 },
        gstRate: 3,
        trackingType: 'quantity',
        isNewArrival: true,
        images: ['/P2.jpeg'],
      })
    ).body;

    studs14k = (
      await admin.post('/products', {
        name: 'Stella Gold Studs',
        sku: 'DJ-14K-01',
        category: category._id,
        metalType: 'gold',
        purity: '14K',
        grossWeight: 2.2,
        netWeight: 2,
        makingCharge: { type: 'percentage', value: 10 },
        gstRate: 3,
        trackingType: 'quantity',
        images: ['/P3.jpeg'],
      })
    ).body;

    await admin.post('/inventory/stock-in', { product: ring24k._id, warehouse: warehouse._id, quantity: 5 });
    await admin.post('/inventory/stock-in', { product: hoops18k._id, warehouse: warehouse._id, quantity: 4 });
  });

  after(() => ctx.stop());

  test('setting 24K, 18K, and 14K rates auto-reprices every product by carat and gram weight', async () => {
    const rateRes = await admin.post('/metal-rates/carat-rates', {
      gold24kPer10g: 100000,
      gold18kPer10g: 75000,
      gold14kPer10g: 60000,
      note: 'Morning Lucknow board',
    });
    assert.equal(rateRes.status, 201);
    assert.equal(rateRes.body.gold24kPer10g, 100000);
    assert.equal(rateRes.body.gold18kPer10g, 75000);
    assert.equal(rateRes.body.gold14kPer10g, 60000);
    assert.equal(rateRes.body.affectedProducts, 3);

    // Public carat-rates endpoint + timing headers
    const publicRates = await ctx.api.get('/api/v1/metal-rates/carat-rates');
    assert.equal(publicRates.status, 200);
    assert.equal(publicRates.body.gold14kPer10g, 60000);
    assert.ok(publicRates.headers['x-response-time']);
    assert.ok(publicRates.headers['x-request-id']);

    // Verify 24K (5g * 10000 = 50000 + 10% making 5000 = 55000 + 3% GST = 56650)
    const p24 = (await ctx.api.get(`/api/v1/products/${ring24k._id}`)).body;
    assert.equal(p24.price.metalValue, 50000);
    assert.equal(p24.price.total, 56650);

    // Verify 18K (4g * 7500 = 30000 + 10% making 3000 = 33000 + 3% GST = 33990)
    const p18 = (await ctx.api.get(`/api/v1/products/${hoops18k._id}`)).body;
    assert.equal(p18.price.metalValue, 30000);
    assert.equal(p18.price.total, 33990);

    // Verify 14K (2g * 6000 = 12000 + 10% making 1200 = 13200 + 3% GST = 13596)
    const p14 = (await ctx.api.get(`/api/v1/products/${studs14k._id}`)).body;
    assert.equal(p14.price.metalValue, 12000);
    assert.equal(p14.price.total, 13596);

    // Preview repricing endpoint projects new prices before saving
    const preview = await admin.get('/metal-rates/preview-repricing?gold24kPer10g=120000&gold18kPer10g=90000&gold14kPer10g=70000');
    assert.equal(preview.status, 200);
    assert.equal(preview.body.count, 3);
    const projected24 = preview.body.items.find((item) => item.sku === 'DJ-24K-01');
    assert.equal(projected24.projectedTotal, 67980);
  });

  test('banners CRUD, reorder, and cached public listing work cleanly', async () => {
    const b1 = (await admin.post('/banners', { title: 'Slide One', image: '/Banners/a1.jpeg', href: '/products' })).body;
    const b2 = (await admin.post('/banners', { title: 'Slide Two', image: '/Banners/a2.jpeg', href: '/products?collection=new' })).body;

    const reordered = await admin.put('/banners/reorder', { ids: [b2._id, b1._id] });
    assert.equal(reordered.status, 200);

    const publicList = await ctx.api.get('/api/v1/banners');
    assert.equal(publicList.status, 200);
    assert.deepEqual(
      publicList.body.items.map((b) => b.title),
      ['Slide Two', 'Slide One'],
    );
  });

  test('transactional order deducts stock, generates invoice, and powers analytics & notifications', async () => {
    const orderRes = await manager.post('/orders', {
      channel: 'online',
      paymentMethod: 'UPI',
      customerName: 'Aarav Shah',
      customerCity: 'Lucknow',
      warehouse: warehouse._id,
      items: [{ product: ring24k._id, quantity: 2 }],
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.grandTotal, 113300); // 2 * 56650
    assert.ok(orderRes.body.invoiceNumber.startsWith('DJ-'));

    // Stock was atomically decremented from 5 -> 3
    const stockRes = await manager.get(`/inventory/stock?product=${ring24k._id}`);
    assert.equal(stockRes.body.items[0].quantity, 3);

    // Customer cannot see another user's order
    const customerOrders = await customer.get('/orders');
    assert.equal(customerOrders.status, 200);
    assert.equal(customerOrders.body.items.length, 0);

    // Analytics overview returns aggregated totals in one call
    const overview = await admin.get('/analytics/overview');
    assert.equal(overview.status, 200);
    assert.equal(overview.body.totals.revenue, 113300);
    assert.equal(overview.body.totals.orders, 1);
    assert.equal(overview.body.goldRates.gold24kPer10g, 100000);

    // Unpaid / Failed customer orders are excluded from total revenue and listed in failedOrders
    const unpaidCustomerOrder = await customer.post('/orders', {
      channel: 'online',
      paymentMethod: 'Razorpay',
      customerName: 'Unpaid Customer',
      items: [{ product: ring24k._id, quantity: 1 }],
    });
    assert.equal(unpaidCustomerOrder.status, 201);
    assert.equal(unpaidCustomerOrder.body.paymentStatus, 'Pending');

    const failedPayment = await customer.post('/payments/razorpay/fail', {
      orderId: unpaidCustomerOrder.body._id,
      reason: 'Card declined by bank',
    });
    assert.equal(failedPayment.status, 200);
    assert.equal(failedPayment.body.data.order.paymentStatus, 'Failed');

    const overviewAfterFailure = await admin.get('/analytics/overview');
    assert.equal(overviewAfterFailure.status, 200);
    assert.equal(overviewAfterFailure.body.totals.revenue, 113300);
    assert.equal(overviewAfterFailure.body.totals.failedOrdersCount, 1);
    assert.ok(
      overviewAfterFailure.body.failedOrders.some((o) => o._id === unpaidCustomerOrder.body._id && o.paymentStatus === 'Failed'),
    );

    // Notifications automatically captured the new order
    const notifications = await admin.get('/notifications');
    assert.equal(notifications.status, 200);
    assert.ok(notifications.body.unreadCount >= 1);

    // Store settings read & update
    const updatedSettings = await admin.patch('/settings', { phone: '+919839011201', city: 'Lucknow' });
    assert.equal(updatedSettings.status, 200);
    assert.equal(updatedSettings.body.success, true);
    assert.equal(updatedSettings.body.message, 'Store settings updated successfully.');
    assert.equal(updatedSettings.body.data.phone, '+919839011201');
  });

  test('standardized user-friendly messages, empty-body check, duplicate check & self-delete guard work', async () => {
    // Empty PATCH body returns friendly 400
    const emptyPatch = await admin.patch(`/products/${ring24k._id}`, {});
    assert.equal(emptyPatch.status, 400);
    assert.equal(emptyPatch.body.success, false);
    assert.equal(emptyPatch.body.error.code, 'BAD_REQUEST');
    assert.match(emptyPatch.body.message, /at least one field/i);

    // Duplicate SKU returns friendly 409
    const dupSku = await admin.post('/products', {
      name: 'Duplicate SKU Ring',
      sku: 'DJ-24K-01',
      category: category._id,
      metalType: 'gold',
      purity: '24K',
      grossWeight: 5.5,
      netWeight: 5,
      makingCharge: { type: 'percentage', value: 10 },
      gstRate: 3,
    });
    assert.equal(dupSku.status, 409);
    assert.equal(dupSku.body.success, false);
    assert.equal(dupSku.body.error.code, 'DUPLICATE_RESOURCE');
    assert.match(dupSku.body.message, /SKU code is already assigned/i);

    // Admin cannot delete their own account
    const selfDelete = await admin.delete(`/users/${admin.user._id}`);
    assert.equal(selfDelete.status, 409);
    assert.equal(selfDelete.body.success, false);
    assert.match(selfDelete.body.message, /cannot delete your own account/i);

    // Validation errors return user-friendly summary & field details
    const invalidRate = await admin.post('/metal-rates/carat-rates', {
      gold24kPer10g: -50,
      gold18kPer10g: 75000,
      gold14kPer10g: 60000,
    });
    assert.equal(invalidRate.status, 422);
    assert.equal(invalidRate.body.success, false);
    assert.equal(invalidRate.body.error.code, 'VALIDATION_ERROR');
    assert.equal(invalidRate.body.error.details[0].field, 'gold24kPer10g');
  });

  test('store settings strip legacy Lucknow/Hazratganj defaults and fall back to admin email & phone', async () => {
    await admin.patch(`/users/${admin.user._id}`, { phone: '+919911223344' });
    const updated = await admin.patch('/settings', {
      email: '',
      phone: '',
      whatsapp: '',
      city: 'Lucknow',
      address: 'Flagship Showroom, Mahatma Gandhi Marg, Hazratganj, Lucknow, Uttar Pradesh 226001',
      gmbMapUrl: 'https://www.google.com/maps/search/?api=1&query=Hazratganj+Lucknow+Uttar+Pradesh+226001',
      gmbEmbedUrl:
        'https://maps.google.com/maps?q=Hazratganj%2C+Lucknow%2C+Uttar+Pradesh+226001&t=&z=15&ie=UTF8&iwloc=&output=embed',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.city, '');
    assert.equal(updated.body.data.address, '');
    assert.equal(updated.body.data.gmbMapUrl, '');
    assert.equal(updated.body.data.gmbEmbedUrl, '');
    assert.equal(updated.body.data.email, admin.user.email);
    assert.equal(updated.body.data.phone, '+919911223344');

    const freshSettings = await customer.get('/settings');
    assert.equal(freshSettings.status, 200);
    assert.equal(freshSettings.body.email, admin.user.email);
    assert.equal(freshSettings.body.phone, '+919911223344');

    const customSettings = await admin.patch('/settings', {
      city: 'Jaipur',
      address: 'Johari Bazaar, Jaipur',
    });
    assert.equal(customSettings.status, 200);
    assert.equal(customSettings.body.data.city, 'Jaipur');
    assert.equal(customSettings.body.data.address, 'Johari Bazaar, Jaipur');

    const varanasiSettings = await admin.patch('/settings', {
      city: 'Varanasi',
      address: 'Sigra, Varanasi',
    });
    assert.equal(varanasiSettings.status, 200);
    assert.equal(varanasiSettings.body.data.city, 'Varanasi');

    const branchesRes = await admin.get('/branches');
    assert.equal(branchesRes.status, 200);
    assert.ok(branchesRes.body.items.some((b) => b.name === 'Varanasi Showroom'));
  });
});
