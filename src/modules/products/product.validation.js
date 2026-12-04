import { z } from 'zod';
import { objectId, pageQuery } from '../../utils/schema.js';
import { METALS } from '../metalRates/metalRate.constants.js';
import { MAKING_CHARGE_TYPES, TRACKING_TYPES } from './product.constants.js';

const amount = z.number().min(0);
const code = z.string().trim().min(2).max(40);
const imageSrc = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine((v) => v.startsWith('/') || /^https?:\/\//i.test(v), 'Image must be a valid URL or relative path');

const fields = {
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens')
    .max(140)
    .optional(),
  sku: code.toUpperCase().regex(/^[A-Z0-9-]+$/, 'Use letters, numbers and hyphens'),
  barcode: code.optional(),
  huid: z.string().trim().max(24).optional(),
  category: objectId,
  collectionName: z.string().trim().max(80).optional(),
  occasion: z.string().trim().max(80).optional(),
  sizeOrLength: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  details: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  metalType: z.enum(METALS),
  purity: z.string().trim().min(1).max(10),
  purityPercentage: z.number().gt(0).max(100).optional(),
  grossWeight: z.number().positive(),
  netWeight: z.number().positive(),
  stoneWeight: amount.optional(),
  makingCharge: z.object({ type: z.enum(MAKING_CHARGE_TYPES), value: amount }),
  stoneCharges: amount.optional(),
  purchaseCost: amount.optional(),
  sellingPrice: amount.nullable().optional(),
  compareAtPrice: amount.nullable().optional(),
  gstRate: z.number().min(0).max(100).optional(),
  images: z.array(imageSrc).max(12).optional(),
  bisHallmarked: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  isNewArrival: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
};

export const createProduct = z.object({ ...fields, trackingType: z.enum(TRACKING_TYPES).optional() });
export const updateProduct = z.object(fields).partial();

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
