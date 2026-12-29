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
    address: {
      type: String,
      trim: true,
      default: 'Flagship Showroom, Mahatma Gandhi Marg, Hazratganj, Lucknow, Uttar Pradesh 226001',
    },
    hours: { type: String, trim: true, default: 'Mon – Sun · 11:00 AM – 8:30 PM' },
    gmbMapUrl: {
      type: String,
      trim: true,
      default: 'https://www.google.com/maps/search/?api=1&query=Hazratganj+Lucknow+Uttar+Pradesh+226001',
    },
    gmbEmbedUrl: {
      type: String,
      trim: true,
      default: 'https://maps.google.com/maps?q=Hazratganj%2C+Lucknow%2C+Uttar+Pradesh+226001&t=&z=15&ie=UTF8&iwloc=&output=embed',
    },
    stateCode: { type: String, trim: true, default: '09' },
    gstin: { type: String, trim: true, default: '09AAACD4120F1Z5' },
    bisRegistration: { type: String, trim: true, default: 'HM/C-81904421' },
    invoicePrefix: { type: String, trim: true, default: 'DJ-LKO-' },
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
