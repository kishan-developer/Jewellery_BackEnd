import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const storeSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'store' },
    brandName: { type: String, trim: true, default: 'Dhammawat Jewellers' },
    tagline: { type: String, trim: true, default: 'Fine gold jewellery, crafted to be worn every day and treasured for generations.' },
    email: { type: String, trim: true, default: 'dhammawatjewellers@gmail.com' },
    phone: { type: String, trim: true, default: '+919876543210' },
    whatsapp: { type: String, trim: true, default: '919876543210' },
    city: { type: String, trim: true, default: 'Lucknow' },
    stateCode: { type: String, trim: true, default: '09' },
    gstin: { type: String, trim: true, default: '09AAACD4120F1Z5' },
    bisRegistration: { type: String, trim: true, default: 'HM/C-81904421' },
    invoicePrefix: { type: String, trim: true, default: 'DJ-LKO-' },
    defaultGoldGstPercent: { type: Number, min: 0, max: 28, default: 3 },
    makingGstPercent: { type: Number, min: 0, max: 28, default: 5 },
    lowStockThreshold: { type: Number, min: 0, default: 3 },
    homePage: { type: Schema.Types.Mixed, default: null },
  },
  schemaOptions,
);

export const StoreSetting = model('StoreSetting', storeSettingSchema);
