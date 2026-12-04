import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const stockSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    warehouse: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    quantity: { type: Number, required: true, min: 0 },
  },
  schemaOptions,
);

stockSchema.index({ product: 1, warehouse: 1 }, { unique: true });

export const Stock = model('Stock', stockSchema);
