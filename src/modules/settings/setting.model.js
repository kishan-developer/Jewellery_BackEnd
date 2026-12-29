import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const storeSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'store' },
    brandName: { type: String, trim: true, default: 'Dhammawat Jewellers' },
    tagline: { type: String, trim: true, default: 'Fine gold jewellery, crafted to be worn every day and treasured for generations.' },
    email: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    whatsapp: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    hours: { type: String, trim: true, default: '' },
    gmbMapUrl: {
      type: String,
      trim: true,
      default: '',
    },
    gmbEmbedUrl: {
      type: String,
      trim: true,
      default: '',
    },
    stateCode: { type: String, trim: true, default: '' },
    gstin: { type: String, trim: true, default: '' },
    bisRegistration: { type: String, trim: true, default: '' },
    invoicePrefix: { type: String, trim: true, default: 'DJ-' },
    defaultGoldGstPercent: { type: Number, min: 0, max: 28, default: 3 },
    makingGstPercent: { type: Number, min: 0, max: 28, default: 5 },
    lowStockThreshold: { type: Number, min: 0, default: 3 },
    razorpayKeyId: { type: String, trim: true, default: '' },
    razorpayKeySecret: { type: String, trim: true, default: '' },
    homePage: { type: Schema.Types.Mixed, default: null },
    navigationMenu: { type: Schema.Types.Mixed, default: null },
    value: { type: Schema.Types.Mixed, default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  schemaOptions,
);

export const StoreSetting = model('StoreSetting', storeSettingSchema);
