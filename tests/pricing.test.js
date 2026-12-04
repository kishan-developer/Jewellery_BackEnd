import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePrice } from '../src/utils/pricing.js';

const ring = { netWeight: 10, purityPercentage: 91.6, stoneCharges: 2000, gstRate: 3 };

test('percentage making charge is taken from the metal value', () => {
  const price = calculatePrice({ ...ring, makingCharge: { type: 'percentage', value: 10 } }, 6000);
  assert.deepEqual(price, {
    ratePerGram: 6000,
    metalValue: 54960,
    makingCharges: 5496,
    stoneCharges: 2000,
    fixedPrice: false,
    taxableAmount: 62456,
    gstRate: 3,
    gst: 1873.68,
    total: 64329.68,
  });
});

test('fixed making charge is added as an amount', () => {
  const price = calculatePrice({ ...ring, makingCharge: { type: 'fixed', value: 3500 } }, 6000);
  assert.equal(price.makingCharges, 3500);
  assert.equal(price.taxableAmount, 60460);
  assert.equal(price.total, 62273.8);
});

test('a fixed selling price replaces the rate-based amount before tax', () => {
  const price = calculatePrice({ ...ring, makingCharge: { type: 'fixed', value: 3500 }, sellingPrice: 80000 }, 6000);
  assert.equal(price.taxableAmount, 80000);
  assert.equal(price.gst, 2400);
  assert.equal(price.total, 82400);
});
