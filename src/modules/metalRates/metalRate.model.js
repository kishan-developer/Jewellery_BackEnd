import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';
import { GOLD_CARATS, RATE_METALS, RATE_UNITS } from './metalRate.constants.js';

// Append-only: a new rate is a new record, so every past rate keeps its timestamp.
const metalRateSchema = new Schema(
  {
    metal: { type: String, enum: RATE_METALS, required: true },
    // Optional carat for carat-wise gold pricing (24, 22, 18, 14). Null represents pure base metal rate.
    carat: { type: Number, enum: [...GOLD_CARATS, null], default: null },
    label: { type: String, trim: true },
    unit: { type: String, enum: RATE_UNITS, default: 'per_gram' },
    displayRate: { type: Number, min: 0 },
    ratePerGram: { type: Number, required: true, min: 0 },
    effectiveFrom: { type: Date, required: true },
    note: { type: String, trim: true },
    setBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { ...schemaOptions, timestamps: { createdAt: true, updatedAt: false } },
);

metalRateSchema.index({ metal: 1, carat: 1, effectiveFrom: -1, createdAt: -1 });
metalRateSchema.index({ metal: 1, effectiveFrom: -1, createdAt: -1 });

export const MetalRate = model('MetalRate', metalRateSchema);
