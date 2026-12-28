import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const collectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
    image: { type: String, trim: true },
    images: [{ type: String, trim: true }],
    isFeatured: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const Collection = model('Collection', collectionSchema);
