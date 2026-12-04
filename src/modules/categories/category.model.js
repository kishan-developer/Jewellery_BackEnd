import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const categorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const Category = model('Category', categorySchema);
