import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const bannerSchema = new Schema(
  {
    slot: { type: String, enum: ['hero', 'campaign'], default: 'hero' },
    eyebrow: { type: String, trim: true, default: '' },
    title: { type: String, trim: true, default: '' },
    text: { type: String, trim: true, default: '' },
    cta: { type: String, trim: true, default: 'Shop now' },
    href: { type: String, trim: true, default: '/products' },
    ctas: [
      {
        _id: false,
        label: { type: String, trim: true, default: '' },
        href: { type: String, trim: true, default: '/products' },
      },
    ],
    showTextOverlay: { type: Boolean, default: false },
    textAlign: { type: String, enum: ['left', 'center', 'right'], default: 'center' },
    fontStyle: { type: String, enum: ['sans', 'serif', 'display'], default: 'sans' },
    textColor: { type: String, trim: true, default: '#FFFFFF' },
    buttonBgColor: { type: String, trim: true, default: '#D4AF37' },
    buttonTextColor: { type: String, trim: true, default: '#0A0A0A' },
    image: { type: String, trim: true },
    mobileImage: { type: String, trim: true },
    background: { type: String, trim: true, default: 'from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

bannerSchema.index({ slot: 1, isActive: 1, sortOrder: 1 });

export const Banner = model('Banner', bannerSchema);
