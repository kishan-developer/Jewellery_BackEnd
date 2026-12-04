import { Schema, model } from 'mongoose';
import { env } from '../../config/env.js';
import { schemaOptions } from '../../utils/schema.js';
import { METALS } from '../metalRates/metalRate.constants.js';
import { MAKING_CHARGE_TYPES, TRACKING_TYPES } from './product.constants.js';

const amount = { type: Number, min: 0 };

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, trim: true, lowercase: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    barcode: { type: String, required: true, unique: true, trim: true },
    huid: { type: String, trim: true, uppercase: true },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    collectionName: { type: String, trim: true },
    occasion: { type: String, trim: true },
    sizeOrLength: { type: String, trim: true },
    description: { type: String, trim: true },
    details: [String],
    tags: [String],
    metalType: { type: String, enum: METALS, required: true },
    purity: { type: String, required: true, trim: true },
    purityPercentage: { type: Number, required: true, min: 0, max: 100 },
    grossWeight: { ...amount, required: true },
    netWeight: { ...amount, required: true },
    stoneWeight: { ...amount, default: 0 },
    makingCharge: {
      type: { type: String, enum: MAKING_CHARGE_TYPES, required: true },
      value: { ...amount, required: true },
    },
    stoneCharges: { ...amount, default: 0 },
    purchaseCost: amount,
    // Optional fixed pre-tax price; when unset the price follows the current metal / carat rate.
    sellingPrice: amount,
    compareAtPrice: amount,
    gstRate: { type: Number, min: 0, max: 100, default: () => env.defaultGstRate },
    trackingType: { type: String, enum: TRACKING_TYPES, default: 'piece' },
    images: [String],
    bisHallmarked: { type: Boolean, default: true },
    isBestseller: { type: Boolean, default: false },
    isNewArrival: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    rating: { type: Number, min: 0, max: 5, default: 5 },
    reviewCount: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
    stockRevision: { type: Number, default: 0, select: false },
  },
  schemaOptions,
);

// Compound indexes for fast storefront & dashboard queries
productSchema.index({ deletedAt: 1, isActive: 1, category: 1, createdAt: -1 });
productSchema.index({ deletedAt: 1, isActive: 1, metalType: 1, purity: 1 });
productSchema.index({ deletedAt: 1, isActive: 1, isBestseller: 1, createdAt: -1 });
productSchema.index({ deletedAt: 1, isActive: 1, isNewArrival: 1, createdAt: -1 });
productSchema.index({ deletedAt: 1, slug: 1 }, { sparse: true });

export const Product = model('Product', productSchema);
