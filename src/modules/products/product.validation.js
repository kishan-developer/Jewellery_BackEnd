import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';
import { METALS } from '../metalRates/metalRate.constants.js';
import {
  COMPONENT_MATERIAL_TYPES,
  COMPONENT_WEIGHT_UNITS,
  MAKING_CHARGE_TYPES,
  TRACKING_TYPES,
} from './product.constants.js';

const amount = z.number().finite('Amount must be finite').min(0).max(1_000_000_000);
const weightFloat = z
  .number()
  .finite('Weight must be a valid finite number')
  .min(0, 'Weight cannot be negative')
  .max(10000, 'Weight cannot exceed 10,000')
  .transform((val) => Math.round((val + Number.EPSILON) * 1000) / 1000);
const positiveWeightFloat = weightFloat.refine((val) => val > 0, 'Weight must be greater than 0');
const code = z.string().trim().min(2).max(40);
const mediaSrc = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine((v) => v.startsWith('/') || /^https?:\/\//i.test(v), 'Media must be a valid URL or relative path');

const metalComponentSchema = z.object({
  id: z.string().trim().max(80).optional(),
  materialType: z.enum(COMPONENT_MATERIAL_TYPES),
  name: z.string().trim().min(1).max(120),
  customMaterialName: z.string().trim().max(80).optional(),
  purity: z.string().trim().max(40).optional(),
  purityPercentage: z.number().min(0).max(100).optional(),
  colour: z.string().trim().max(60).optional(),
  sizeOrLength: z.string().trim().max(80).optional(),
  grossWeight: weightFloat.optional(),
  netWeight: weightFloat.optional(),
  weightUnit: z.enum(COMPONENT_WEIGHT_UNITS).optional(),
  ratePerUnit: amount.optional(),
  price: amount.optional(),
  originalPrice: amount.optional(),
  isManualPriceOverride: z.boolean().optional(),
  useLiveRate: z.boolean().optional(),
  makingChargeType: z.enum(MAKING_CHARGE_TYPES).optional(),
  makingChargeValue: amount.optional(),
  quality: z.string().trim().max(60).optional(),
  diamondType: z.string().trim().max(60).optional(),
  diamondCut: z.string().trim().max(60).optional(),
  diamondClarity: z.string().trim().max(40).optional(),
  diamondColour: z.string().trim().max(40).optional(),
  shapeCut: z.string().trim().max(60).optional(),
  stoneCount: z.number().int().min(0).optional(),
  colorStone: z.string().trim().max(80).optional(),
  stoneType: z.string().trim().max(60).optional(),
  certificate: z.string().trim().max(80).optional(),
  certificateNo: z.string().trim().max(80).optional(),
  finish: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(300).optional(),
}).refine(
  (c) => (c.grossWeight ?? 0) <= 0 || (c.netWeight ?? 0) <= c.grossWeight,
  'Component netWeight cannot exceed grossWeight',
);

const fields = {
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens')
    .max(140)
    .optional(),
  brand: z.string().trim().max(80).optional(),
  productType: z.string().trim().max(80).optional(),
  designer: z.string().trim().max(80).optional(),
  sku: code.toUpperCase().regex(/^[A-Z0-9-]+$/, 'Use letters, numbers and hyphens'),
  barcode: code.optional(),
  huid: z.string().trim().max(24).optional(),
  category: objectId,
  collectionName: z.string().trim().max(80).optional(),
  occasion: z.string().trim().max(80).optional(),
  sizeOrLength: z.string().trim().max(80).optional(),
  description: z.string().trim().max(5000).optional(),
  details: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  metalType: z.enum(METALS),
  metalLabel: z.string().trim().max(80).optional(),
  goldColour: z.string().trim().max(60).optional(),
  finish: z.string().trim().max(60).optional(),
  hallmarkStatus: z.string().trim().max(40).optional(),
  purity: z.string().trim().min(1).max(20),
  purityPercentage: z.number().gt(0).max(100).optional(),
  grossWeight: positiveWeightFloat,
  netWeight: positiveWeightFloat,
  stoneWeight: weightFloat.optional(),
  makingCharge: z.object({ type: z.enum(MAKING_CHARGE_TYPES), value: amount }),
  stoneCharges: amount.optional(),
  additionalCharges: z
    .object({
      stoneSetting: amount.optional(),
      wastagePercent: amount.optional(),
      wastageAmount: amount.optional(),
      otherCharges: amount.optional(),
      discount: amount.optional(),
    })
    .optional(),
  purchaseCost: amount.optional(),
  sellingPrice: amount.nullable().optional(),
  compareAtPrice: amount.nullable().optional(),
  gstRate: z.number().min(0).max(100).optional(),
  reorderLevel: z.number().int().min(0).optional(),
  images: z.array(mediaSrc).max(12).optional(),
  videos: z.array(mediaSrc).max(6).optional(),
  bisHallmarked: z.boolean().optional(),
  certification: z
    .object({
      agency: z.string().trim().max(60).optional(),
      certificateNo: z.string().trim().max(80).optional(),
      certificateUrl: z.string().trim().max(1000).optional(),
    })
    .optional(),
  diamondDetails: z
    .object({
      weightCarat: weightFloat.optional(),
      quality: z.string().trim().max(60).optional(),
      type: z.string().trim().max(60).optional(),
      colorStone: z.string().trim().max(80).optional(),
      shapeCut: z.string().trim().max(60).optional(),
      cut: z.string().trim().max(60).optional(),
      clarity: z.string().trim().max(40).optional(),
      colour: z.string().trim().max(40).optional(),
      stoneCount: z.number().int().min(0).optional(),
    })
    .optional(),
  gemstoneDetails: z
    .object({
      stoneName: z.string().trim().max(80).optional(),
      stoneType: z.string().trim().max(60).optional(),
      stoneColour: z.string().trim().max(60).optional(),
      shape: z.string().trim().max(60).optional(),
      weightCarat: weightFloat.optional(),
      quantity: z.number().int().min(0).optional(),
      rate: amount.optional(),
      totalPrice: amount.optional(),
    })
    .optional(),
  advancedAttributes: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60),
        value: z.string().trim().min(1).max(160),
      }),
    )
    .max(30)
    .optional(),
  metalComponents: z.array(metalComponentSchema).max(30).optional(),
  variantOptions: z
    .array(
      z.object({
        id: z.string().trim().max(60).optional(),
        name: z.string().trim().min(1).max(60),
        values: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
      }),
    )
    .max(5)
    .optional(),
  variants: z
    .array(
      z.object({
        id: z.string().trim().max(80).optional(),
        title: z.string().trim().min(1).max(160),
        options: z.record(z.string(), z.string()),
        isCustom: z.boolean().optional(),
        metal: z.string().trim().max(80).optional(),
        metalColour: z.string().trim().max(60).optional(),
        purityPercentage: z.number().gt(0).max(100).optional(),
        sizeOrLength: z.string().trim().max(80).optional(),
        grossWeightGrams: weightFloat.optional(),
        netWeightGrams: weightFloat.optional(),
        sku: z.string().trim().max(60).optional(),
        huid: z.string().trim().max(32).optional(),
        image: z.string().trim().max(1000).optional(),
        bisHallmarked: z.boolean().optional(),
        price: amount,
        compareAtPrice: amount.nullable().optional(),
        stockQty: z.number().int().min(0).optional(),
        available: z.boolean().optional(),
      }),
    )
    .max(200)
    .optional(),
  isBestseller: z.boolean().optional(),
  isNewArrival: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
};

export const createProduct = z.object({
  ...fields,
  trackingType: z.enum(TRACKING_TYPES).optional(),
  stockQty: z.number().int().min(0).max(100000).optional(),
  warehouseId: objectId.optional(),
});
export const updateProduct = z
  .object({
    ...fields,
    trackingType: z.enum(TRACKING_TYPES).optional(),
    stockQty: z.number().int().min(0).max(100000).optional(),
    warehouseId: objectId.optional(),
  })
  .partial();

export const bulkCreateProducts = z.object({
  items: z
    .array(
      createProduct.extend({
        stockQty: z.number().int().min(0).max(100000).optional(),
      }),
    )
    .min(1, 'Provide at least 1 product to upload')
    .max(200, 'Maximum 200 products can be uploaded per batch'),
  onDuplicateSku: z.enum(['skip', 'update', 'error']).optional().default('skip'),
  warehouseId: objectId.optional(),
});

export const bulkLookupSkus = z.object({
  codes: z.array(code).min(1, 'Provide at least 1 SKU or code').max(300, 'Maximum 300 codes per lookup'),
});

export const listProducts = pageQuery.extend({
  category: objectId.optional(),
  metalType: z.enum(METALS).optional(),
  purity: z.string().trim().max(10).optional(),
  collection: z.string().trim().max(80).optional(),
  isBestseller: z.enum(['true', 'false']).optional(),
  isNewArrival: z.enum(['true', 'false']).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(['newest', 'rating', 'weight-asc', 'weight-desc']).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
});

export const lookupParams = z.object({ code });
export const slugParams = z.object({ slug: z.string().trim().min(1).max(140) });
export const deleteProductQuery = z.object({
  force: z.enum(['true', 'false', '1', '0']).optional(),
});
