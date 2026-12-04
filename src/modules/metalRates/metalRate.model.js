import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';
import { GOLD_CARATS, METALS } from './metalRate.constants.js';

// Append-only: a new rate is a new record, so every past rate keeps its timestamp.
const metalRateSchema = new Schema(
  {
    metal: { type: String, enum: METALS, required: true },
    // Optional carat for carat-wise gold pricing (24, 22, 18, 14). Null represents pure base metal rate.
    carat: { type: Number, enum: [...GOLD_CARATS, null], default: null },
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
