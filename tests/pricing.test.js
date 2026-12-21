import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setCaratRates } from '../src/modules/metalRates/metalRate.validation.js';
import { createProduct, updateProduct } from '../src/modules/products/product.validation.js';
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

test('multi-metal composition aggregates gold, diamond, silver, and custom components', () => {
  const multiProduct = {
    metalType: 'gold',
    purity: '18K',
    purityPercentage: 75,
    netWeight: 5.5,
    makingCharge: { type: 'percentage', value: 12 },
    stoneCharges: 0,
    gstRate: 3,
    metalComponents: [
      {
        materialType: 'gold',
        name: '18K Yellow Gold',
        purity: '18K',
        purityPercentage: 75,
        netWeight: 4.0,
        grossWeight: 4.2,
        weightUnit: 'g',
        ratePerUnit: 9495,
        price: 37980,
        useLiveRate: true,
        makingChargeType: 'percentage',
        makingChargeValue: 15,
      },
      {
        materialType: 'silver',
        name: '925 Silver Accent',
        purity: '925',
        purityPercentage: 92.5,
        netWeight: 1.5,
        grossWeight: 1.5,
        weightUnit: 'g',
        ratePerUnit: 120,
        price: 180,
        makingChargeType: 'fixed',
        makingChargeValue: 250,
      },
      {
        materialType: 'diamond',
        name: 'Natural Solitaire Diamond',
        netWeight: 0.45,
        grossWeight: 0.45,
        weightUnit: 'ct',
        ratePerUnit: 80000,
        price: 36000,
        quality: 'VVS-EF',
        diamondType: 'Natural',
      },
      {
        materialType: 'custom',
        name: 'Zambian Emerald',
        customMaterialName: 'Emerald',
        netWeight: 0.25,
        grossWeight: 0.25,
        weightUnit: 'ct',
        price: 4500,
      },
    ],
  };

  const price = calculatePrice(multiProduct, 13055, { 24: 13055, 18: 9495, 14: 7385 });
  // Gold: 4 * 9495 = 37980, Silver: 180 -> metalValue = 38160
  // Making: 15% of 37980 (5697) + 250 = 5947
  // Stones/Custom: 36000 + 4500 = 40500
  // Taxable: 38160 + 5947 + 40500 = 84607; GST 3% = 2538.21; Total = 87145.21
  assert.equal(price.metalValue, 38160);
  assert.equal(price.makingCharges, 5947);
  assert.equal(price.stoneCharges, 40500);
  assert.equal(price.taxableAmount, 84607);
  assert.equal(price.gst, 2538.21);
  assert.equal(price.total, 87145.21);
});

test('product validation accepts multi-metal components and advanced options on create & update', () => {
  const payload = {
    name: 'Aurelia Multi-Metal Ring',
    brand: 'Dhammawat Jewellers',
    sku: 'DJ-MM-101',
    category: '65f1a2b3c4d5e6f7a8b9c0d1',
    metalType: 'gold',
    goldColour: 'Yellow Gold',
    purity: '18K',
    grossWeight: 6.0,
    netWeight: 5.5,
    makingCharge: { type: 'percentage', value: 12 },
    certification: { agency: 'IGI & BIS', certificateNo: 'IGI-998812' },
    diamondDetails: {
      weightCarat: 0.45,
      quality: 'VVS-EF',
      type: 'Natural',
      colorStone: 'Emerald',
      shapeCut: 'Round Brilliant',
      stoneCount: 15,
    },
    advancedAttributes: [{ key: 'Finish', value: 'High Polish' }],
    metalComponents: [
      {
        materialType: 'gold',
        name: '18K Yellow Gold',
        purity: '18K',
        purityPercentage: 75,
        colour: 'Yellow Gold',
        grossWeight: 4.2,
        netWeight: 4.0,
        weightUnit: 'g',
        ratePerUnit: 9495,
        price: 37980,
      },
      {
        materialType: 'custom',
        name: 'Custom Kundan Foil',
        customMaterialName: '24K Kundan Foil',
        grossWeight: 0.3,
        netWeight: 0.25,
        weightUnit: 'g',
        price: 2500,
      },
    ],
  };

  const parsedCreate = createProduct.parse(payload);
  assert.equal(parsedCreate.metalComponents.length, 2);
  assert.equal(parsedCreate.brand, 'Dhammawat Jewellers');

  const parsedUpdate = updateProduct.parse({
    metalComponents: payload.metalComponents,
    goldColour: 'Rose Gold',
  });
  assert.equal(parsedUpdate.metalComponents.length, 2);
  assert.equal(parsedUpdate.goldColour, 'Rose Gold');
});

test('metal rate validation accepts diamond, silver, stone, and custom otherMetals alongside gold carats', () => {
  const parsed = setCaratRates.parse({
    gold24kPer10g: 130550,
    gold18kPer10g: 94950,
    gold14kPer10g: 73850,
    otherMetals: [
      { category: 'diamond', name: 'Natural Diamond (VVS-EF)', unit: 'per_carat', rate: 80000 },
      { category: 'silver', name: '999 Fine Silver', unit: 'per_10g', rate: 1200 },
      { category: 'stone', name: 'Natural Emerald Stone', unit: 'per_carat', rate: 18000 },
      { category: 'custom', name: 'Palladium', unit: 'per_gram', rate: 3200 },
    ],
  });
  assert.equal(parsed.otherMetals.length, 4);
  assert.equal(parsed.otherMetals[0].category, 'diamond');
  assert.equal(parsed.otherMetals[1].category, 'silver');
  assert.equal(parsed.otherMetals[2].category, 'stone');
});

test('diamond 0.45 ct * 80000 = 36000 and manual price override of 90000 is preserved', () => {
  const autoCalc = calculatePrice(
    {
      metalType: 'gold',
      purity: '18K',
      purityPercentage: 75,
      netWeight: 0.45,
      makingCharge: { type: 'fixed', value: 0 },
      gstRate: 3,
      metalComponents: [
        {
          materialType: 'diamond',
          name: 'Solitaire Diamond',
          netWeight: 0.45,
          weightUnit: 'ct',
          ratePerUnit: 80000,
          price: 0,
          isManualPriceOverride: false,
        },
      ],
    },
    13055,
  );
  assert.equal(autoCalc.stoneCharges, 36000);
  assert.equal(autoCalc.gst, 1080);
  assert.equal(autoCalc.total, 37080);

  const manualOverride = calculatePrice(
    {
      metalType: 'gold',
      purity: '18K',
      purityPercentage: 75,
      netWeight: 0.45,
      makingCharge: { type: 'fixed', value: 0 },
      gstRate: 3,
      metalComponents: [
        {
          materialType: 'diamond',
          name: 'Solitaire Diamond',
          netWeight: 0.45,
          weightUnit: 'ct',
          ratePerUnit: 80000,
          price: 90000,
          isManualPriceOverride: true,
        },
      ],
    },
    13055,
  );
  assert.equal(manualOverride.stoneCharges, 90000);
  assert.equal(manualOverride.gst, 2700);
  assert.equal(manualOverride.total, 92700);
});

test('per_gram making charge and additionalCharges (setting, wastage, other, discount) compute accurately', () => {
  const price = calculatePrice(
    {
      metalType: 'gold',
      purity: '22K',
      purityPercentage: 91.6,
      netWeight: 10,
      makingCharge: { type: 'per_gram', value: 650 },
      stoneCharges: 0,
      additionalCharges: {
        stoneSetting: 1200,
        wastagePercent: 2,
        otherCharges: 500,
        discount: 1000,
      },
      gstRate: 3,
    },
    10000,
  );
  // metalValue = 91600; making = 10 * 650 = 6500; wastage 2% of 91600 = 1832
  // extra = 1200 + 1832 + 500 - 1000 = 2532; taxable = 91600 + 6500 + 2532 = 100632
  // gst 3% = 3018.96; total = 103650.96
  assert.equal(price.metalValue, 91600);
  assert.equal(price.makingCharges, 6500);
  assert.equal(price.taxableAmount, 100632);
  assert.equal(price.gst, 3018.96);
  assert.equal(price.total, 103650.96);
});

test('createProduct validation accepts extended productType, gemstoneDetails, additionalCharges, and variant image', () => {
  const parsed = createProduct.parse({
    name: 'Royal Emerald Halo Ring',
    brand: 'Dhammawat Jewellers',
    productType: 'Studded Diamond',
    designer: 'Awadh Atelier',
    sku: 'DJ-EMR-202',
    category: '65f1a2b3c4d5e6f7a8b9c0d1',
    metalType: 'gold',
    hallmarkStatus: 'Verified',
    purity: '18K',
    grossWeight: 4.5,
    netWeight: 3.8,
    makingCharge: { type: 'per_gram', value: 700 },
    additionalCharges: { stoneSetting: 800, wastagePercent: 1.5, otherCharges: 200, discount: 500 },
    gemstoneDetails: {
      stoneName: 'Zambian Emerald',
      stoneType: 'Natural',
      stoneColour: 'Deep Green',
      shape: 'Oval',
      weightCarat: 0.25,
      quantity: 1,
      rate: 18000,
      totalPrice: 4500,
    },
    variants: [
      {
        title: '18K Rose Gold / Size 14',
        options: { Purity: '18K', 'Metal Colour': 'Rose Gold' },
        metalColour: 'Rose Gold',
        image: '/P1.jpeg',
        price: 92000,
      },
    ],
  });
  assert.equal(parsed.productType, 'Studded Diamond');
  assert.equal(parsed.gemstoneDetails.stoneName, 'Zambian Emerald');
  assert.equal(parsed.variants[0].image, '/P1.jpeg');
});

test('multi-metal product with manual sellingPrice override preserves component breakdown and fixed total', () => {
  const price = calculatePrice(
    {
      metalType: 'gold',
      purity: '18K',
      purityPercentage: 75,
      netWeight: 5,
      makingCharge: { type: 'percentage', value: 12 },
      gstRate: 3,
      sellingPrice: 180000,
      metalComponents: [
        { materialType: 'gold', name: '18K Gold', netWeight: 4, price: 37980, makingChargeType: 'percentage', makingChargeValue: 12 },
        { materialType: 'diamond', name: 'Diamond', netWeight: 0.45, weightUnit: 'ct', price: 90000 },
      ],
    },
    13055,
  );
  assert.equal(price.metalValue, 37980);
  assert.equal(price.stoneCharges, 90000);
  assert.equal(price.fixedPrice, true);
  assert.equal(price.taxableAmount, 180000);
  assert.equal(price.gst, 5400);
  assert.equal(price.total, 185400);
});
