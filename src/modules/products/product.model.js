import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';
import { METALS } from '../metalRates/metalRate.constants.js';
import {
  COMPONENT_MATERIAL_TYPES,
  COMPONENT_WEIGHT_UNITS,
  MAKING_CHARGE_TYPES,
  TRACKING_TYPES,
} from './product.constants.js';

const amount = { type: Number, min: 0 };

const metalComponentSchema = new Schema(
  {
    _id: false,
    id: { type: String, trim: true },
    materialType: { type: String, enum: COMPONENT_MATERIAL_TYPES, required: true },
    name: { type: String, required: true, trim: true },
    customMaterialName: { type: String, trim: true },
    purity: { type: String, trim: true },
    purityPercentage: { type: Number, min: 0, max: 100 },
    colour: { type: String, trim: true },
    sizeOrLength: { type: String, trim: true },
    grossWeight: { ...amount, default: 0 },
    netWeight: { ...amount, default: 0 },
    weightUnit: { type: String, enum: COMPONENT_WEIGHT_UNITS, default: 'g' },
    ratePerUnit: { ...amount, default: 0 },
    price: { ...amount, default: 0 },
    originalPrice: amount,
    isManualPriceOverride: { type: Boolean, default: false },
    useLiveRate: { type: Boolean, default: false },
    makingChargeType: { type: String, enum: MAKING_CHARGE_TYPES, default: 'percentage' },
    makingChargeValue: { ...amount, default: 0 },
    quality: { type: String, trim: true },
    diamondType: { type: String, trim: true },
    diamondCut: { type: String, trim: true },
    diamondClarity: { type: String, trim: true },
    diamondColour: { type: String, trim: true },
    shapeCut: { type: String, trim: true },
    stoneCount: { type: Number, min: 0 },
    colorStone: { type: String, trim: true },
    stoneType: { type: String, trim: true },
    certificate: { type: String, trim: true },
    certificateNo: { type: String, trim: true },
    finish: { type: String, trim: true },
    notes: { type: String, trim: true },
  },
  { _id: false },
);

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, trim: true, lowercase: true },
    brand: { type: String, trim: true, default: 'Dhammawat Jewellers' },
    productType: { type: String, trim: true },
    designer: { type: String, trim: true },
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
    metalLabel: { type: String, trim: true },
    goldColour: { type: String, trim: true },
    finish: { type: String, trim: true },
    hallmarkStatus: { type: String, trim: true, default: 'Verified' },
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
    additionalCharges: {
      stoneSetting: { ...amount, default: 0 },
      wastagePercent: { ...amount, default: 0 },
      wastageAmount: { ...amount, default: 0 },
      otherCharges: { ...amount, default: 0 },
      discount: { ...amount, default: 0 },
    },
    purchaseCost: amount,
    // Optional fixed pre-tax price; when unset the price follows the current metal / carat rate.
    sellingPrice: amount,
    compareAtPrice: amount,
    gstRate: { type: Number, min: 0, max: 100, default: () => Number(process.env.DEFAULT_GST_RATE ?? 3) },
    reorderLevel: { type: Number, min: 0, default: 3 },
    trackingType: { type: String, enum: TRACKING_TYPES, default: 'piece' },
    images: [String],
    videos: [String],
    bisHallmarked: { type: Boolean, default: true },
    certification: {
      agency: { type: String, trim: true },
      certificateNo: { type: String, trim: true },
      certificateUrl: { type: String, trim: true },
    },
    diamondDetails: {
      weightCarat: amount,
      quality: { type: String, trim: true },
      type: { type: String, trim: true },
      colorStone: { type: String, trim: true },
      shapeCut: { type: String, trim: true },
      cut: { type: String, trim: true },
      clarity: { type: String, trim: true },
      colour: { type: String, trim: true },
      stoneCount: { type: Number, min: 0 },
    },
    gemstoneDetails: {
      stoneName: { type: String, trim: true },
      stoneType: { type: String, trim: true },
      stoneColour: { type: String, trim: true },
      shape: { type: String, trim: true },
      weightCarat: amount,
      quantity: { type: Number, min: 0 },
      rate: amount,
      totalPrice: amount,
    },
    advancedAttributes: [
      {
        _id: false,
        key: { type: String, required: true, trim: true },
        value: { type: String, required: true, trim: true },
      },
    ],
    metalComponents: [metalComponentSchema],
    variantOptions: [
      {
        _id: false,
        id: { type: String, trim: true },
        name: { type: String, required: true, trim: true },
        values: [{ type: String, trim: true }],
      },
    ],
    variants: [
      {
        _id: false,
        id: { type: String, trim: true },
        title: { type: String, required: true, trim: true },
        options: { type: Map, of: String, default: {} },
        isCustom: { type: Boolean, default: false },
        metal: { type: String, trim: true },
        metalColour: { type: String, trim: true },
        purityPercentage: { type: Number, min: 0, max: 100 },
        sizeOrLength: { type: String, trim: true },
        grossWeightGrams: amount,
        netWeightGrams: amount,
        sku: { type: String, trim: true, uppercase: true },
        huid: { type: String, trim: true, uppercase: true },
        image: { type: String, trim: true },
        bisHallmarked: { type: Boolean, default: true },
        price: amount,
        compareAtPrice: amount,
        stockQty: { type: Number, min: 0, default: 0 },
        available: { type: Boolean, default: true },
      },
    ],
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
