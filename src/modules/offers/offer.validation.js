import { z } from 'zod';
import { objectId } from '../../utils/schema.js';
import { DISCOUNT_TYPES, OFFER_KINDS, OFFER_SCOPES } from './offer.model.js';

const baseFields = {
  title: z.string().trim().min(2).max(140),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,32}$/, 'Coupon code must be 2–32 uppercase letters, numbers, - or _')
    .nullable()
    .optional(),
  kind: z.enum(OFFER_KINDS).default('coupon'),
  discountType: z.enum(DISCOUNT_TYPES).default('percentage'),
  discountValue: z.number().finite().positive('Discount value must be greater than 0'),
  maxDiscountAmount: z.number().finite().min(0).nullable().optional(),
  minOrderValue: z.number().finite().min(0).default(0),
  scope: z.enum(OFFER_SCOPES).default('all'),
  productIds: z.array(objectId).max(500).default([]),
  categoryIds: z.array(objectId).max(100).default([]),
  usageLimit: z.number().int().min(1).nullable().optional(),
  perUserLimit: z.number().int().min(1).default(1),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  highlightText: z.string().trim().max(240).optional().default(''),
  isActive: z.boolean().default(true),
};

export const createOffer = z
  .object(baseFields)
  .refine((d) => d.kind !== 'coupon' || Boolean(d.code), 'Coupon code is required for coupon type')
  .refine((d) => d.discountType !== 'percentage' || d.discountValue <= 100, 'Percentage discount cannot exceed 100%')
  .refine(
    (d) => d.scope !== 'selected' || d.productIds.length > 0 || d.categoryIds.length > 0,
    'Select at least one product or category when scope is Selected Products',
  );

export const updateOffer = z
  .object({
    title: baseFields.title.optional(),
    code: baseFields.code,
    kind: z.enum(OFFER_KINDS).optional(),
    discountType: z.enum(DISCOUNT_TYPES).optional(),
    discountValue: baseFields.discountValue.optional(),
    maxDiscountAmount: baseFields.maxDiscountAmount,
    minOrderValue: z.number().finite().min(0).optional(),
    scope: z.enum(OFFER_SCOPES).optional(),
    productIds: z.array(objectId).max(500).optional(),
    categoryIds: z.array(objectId).max(100).optional(),
    usageLimit: baseFields.usageLimit,
    perUserLimit: z.number().int().min(1).optional(),
    startDate: baseFields.startDate,
    endDate: baseFields.endDate,
    highlightText: z.string().trim().max(240).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (d) => d.discountType !== 'percentage' || d.discountValue === undefined || d.discountValue <= 100,
    'Percentage discount cannot exceed 100%',
  );

export const validateOfferBody = z.object({
  code: z.string().trim().toUpperCase().min(1).max(32),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        categoryId: z.string().trim().optional(),
        unitPrice: z.number().min(0).optional(),
        quantity: z.number().int().min(1).max(50).default(1),
      }),
    )
    .min(1)
    .max(50),
});
