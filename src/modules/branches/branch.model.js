import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const branchSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const Branch = model('Branch', branchSchema);
