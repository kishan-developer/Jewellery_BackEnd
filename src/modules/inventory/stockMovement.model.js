import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';
import { MOVEMENT_TYPES } from './inventory.constants.js';

// The ledger: one immutable row per stock change. Rows are only ever inserted.
const stockMovementSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    warehouse: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    type: { type: String, enum: MOVEMENT_TYPES, required: true },
    quantity: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    reason: { type: String, trim: true },
    reference: { type: String, trim: true },
    transfer: Schema.Types.ObjectId,
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { ...schemaOptions, timestamps: { createdAt: true, updatedAt: false } },
);

stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ branch: 1, createdAt: -1 });

export const StockMovement = model('StockMovement', stockMovementSchema);
