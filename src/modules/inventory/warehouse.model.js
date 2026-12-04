import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';
import { WAREHOUSE_TYPES } from './inventory.constants.js';

const warehouseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    type: { type: String, enum: WAREHOUSE_TYPES, default: 'showroom' },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const Warehouse = model('Warehouse', warehouseSchema);
