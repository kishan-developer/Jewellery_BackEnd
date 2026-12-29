import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

export const OFFER_KINDS = ['coupon', 'offer'];
export const DISCOUNT_TYPES = ['percentage', 'fixed'];
export const OFFER_SCOPES = ['all', 'selected'];

const offerSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true, default: null },
    kind: { type: String, enum: OFFER_KINDS, default: 'coupon' },
    discountType: { type: String, enum: DISCOUNT_TYPES, default: 'percentage' },
    discountValue: { type: Number, required: true, min: 0 },
    maxDiscountAmount: { type: Number, min: 0, default: null },
    minOrderValue: { type: Number, min: 0, default: 0 },
    scope: { type: String, enum: OFFER_SCOPES, default: 'all' },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    categoryIds: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    usageLimit: { type: Number, min: 1, default: null },
    usedCount: { type: Number, min: 0, default: 0 },
    perUserLimit: { type: Number, min: 1, default: 1 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    highlightText: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

offerSchema.index(
  { code: 1 },
  {
    unique: true,
    partialFilterExpression: { code: { $type: 'string', $gt: '' } },
  },
);
offerSchema.index({ isActive: 1, startDate: 1, endDate: 1 });

export const Offer = model('Offer', offerSchema);
