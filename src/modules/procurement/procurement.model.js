import mongoose from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const { ObjectId } = mongoose.Schema.Types;

const supplierSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    city: { type: String, trim: true, default: '' },
    specialty: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    gstin: { type: String, trim: true, default: '' },
    activeOrders: { type: Number, min: 0, default: 0 },
    balance: { type: Number, min: 0, default: 0 },
    rating: { type: Number, min: 0, max: 5, default: 4.8 },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);
supplierSchema.index({ name: 1 });

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, trim: true },
    kind: { type: String, enum: ['order', 'request'], default: 'order' },
    supplier: { type: ObjectId, ref: 'Supplier', default: null },
    supplierName: { type: String, required: true, trim: true },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    itemsDescription: { type: String, required: true, trim: true },
    weightGrams: { type: Number, min: 0, default: 0 },
    amount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Requested', 'Approved', 'In Transit', 'Received', 'Cancelled'],
      default: 'Approved',
    },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    receivedAt: { type: Date, default: null },
  },
  schemaOptions,
);
purchaseOrderSchema.index({ status: 1, createdAt: -1 });
purchaseOrderSchema.index({ supplier: 1, createdAt: -1 });

export const Supplier = mongoose.model('Supplier', supplierSchema);
export const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema);
