import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.js';

let ctx;
let admin;
let customer;
let product;

before(async () => {
  ctx = await startApp();
  admin = await ctx.as('admin');
  customer = await ctx.as('customer');
  const category = (await admin.post('/categories', { name: 'Rings', slug: 'rings' })).body;
  product = (
    await admin.post('/products', {
      name: 'Royal Solitaire Ring',
      sku: 'REV-RING-1',
      category: category._id,
      metalType: 'gold',
      purity: '18K',
      grossWeight: 3.4,
      netWeight: 3.2,
      makingCharge: { type: 'percentage', value: 12 },
    })
  ).body;
});

after(() => ctx.stop());

test('customer product reviews sync with product rating and admin moderation', async () => {
  // Guest / customer can submit a review by product ID or slug
  const guestRes = await ctx.api.post(`/api/v1/reviews/product/${product.slug}`).send({
    rating: 5,
    title: 'Gorgeous ring',
    comment: 'Superb polish and exact 18K finish.',
    reviewerName: 'Meera Patel',
    reviewerEmail: 'meera@example.com',
  });
  assert.equal(guestRes.status, 201);
  assert.equal(guestRes.body.summary.averageRating, 5);
  assert.equal(guestRes.body.summary.reviewCount, 1);

  const custRes = await customer.post(`/reviews/product/${product._id}`, {
    rating: 3,
    title: 'Good but slightly snug',
    comment: 'Loved the sparkle, sizing ran half a size small.',
  });
  assert.equal(custRes.status, 201);
  assert.equal(custRes.body.summary.averageRating, 4);
  assert.equal(custRes.body.summary.reviewCount, 2);

  // Public list hides reviewerEmail and computes star breakdown
  const pubList = await ctx.api.get(`/api/v1/reviews/product/${product._id}`);
  assert.equal(pubList.status, 200);
  assert.equal(pubList.body.items.length, 2);
  assert.equal(pubList.body.items[0].reviewerEmail, undefined);
  assert.equal(pubList.body.summary.averageRating, 4);

  // Customer cannot access admin moderation endpoints
  assert.equal((await customer.get('/reviews')).status, 403);

  // Admin can list, reply, hide, and recalculate rating
  const adminList = await admin.get(`/reviews?product=${product._id}`);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.items.length, 2);
  assert.equal(adminList.body.stats.approved, 2);

  const threeStarReview = adminList.body.items.find((r) => r.rating === 3);
  const replied = await admin.patch(`/reviews/${threeStarReview._id}`, {
    status: 'Hidden',
    adminReply: 'We offer complimentary one-time resizing at our showroom.',
  });
  assert.equal(replied.status, 200);
  assert.equal(replied.body.status, 'Hidden');

  // Product summary & public listing now show only 1 approved 5-star review
  const afterHide = await ctx.api.get(`/api/v1/reviews/product/${product._id}`);
  assert.equal(afterHide.status, 200);
  assert.equal(afterHide.body.items.length, 1);
  assert.equal(afterHide.body.summary.averageRating, 5);
  assert.equal(afterHide.body.summary.reviewCount, 1);

  const delRes = await admin.delete(`/reviews/${threeStarReview._id}`);
  assert.equal(delRes.status, 204);
});
