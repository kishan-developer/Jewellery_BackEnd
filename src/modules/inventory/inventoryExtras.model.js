import mongoose from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const { ObjectId } = mongoose.Schema.Types;

const stockRequestSchema = new mongoose.Schema(
  {
    requestCode: { type: String, required: true, unique: true, trim: true },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    branchName: { type: String, trim: true, default: '' },
    product: { type: ObjectId, ref: 'Product', default: null },
    sku: { type: String, trim: true, default: '' },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['Pending', 'Approved', 'Fulfilled', 'Rejected'], default: 'Pending' },
    notes: { type: String, trim: true, default: '' },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
    requestedByName: { type: String, trim: true, default: '' },
    reviewedBy: { type: ObjectId, ref: 'User', default: null },
  },
  schemaOptions,
);
stockRequestSchema.index({ branch: 1, status: 1, createdAt: -1 });

const stockAuditItemSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, trim: true },
    productName: { type: String, required: true, trim: true },
    warehouse: { type: String, trim: true, default: '' },
    systemQty: { type: Number, required: true, min: 0 },
    physicalQty: { type: Number, required: true, min: 0 },
    variance: { type: Number, required: true },
  },
  { _id: false },
);

const stockAuditSchema = new mongoose.Schema(
  {
    auditCode: { type: String, required: true, unique: true, trim: true },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    branchName: { type: String, trim: true, default: '' },
    warehouse: { type: ObjectId, ref: 'Warehouse', default: null },
    warehouseName: { type: String, trim: true, default: '' },
    items: { type: [stockAuditItemSchema], default: [] },
    totalAudited: { type: Number, required: true, min: 0 },
    matchedCount: { type: Number, required: true, min: 0 },
    discrepancyCount: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true, default: '' },
    auditedBy: { type: ObjectId, ref: 'User', required: true },
    auditedByName: { type: String, trim: true, default: '' },
  },
  schemaOptions,
);
stockAuditSchema.index({ branch: 1, createdAt: -1 });

const damagedItemSchema = new mongoose.Schema(
  {
    caseCode: { type: String, required: true, unique: true, trim: true },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    branchName: { type: String, trim: true, default: '' },
    product: { type: ObjectId, ref: 'Product', default: null },
    sku: { type: String, trim: true, default: '' },
    productName: { type: String, required: true, trim: true },
    netWeightGrams: { type: Number, min: 0, default: 0 },
    issue: { type: String, required: true, trim: true },
    disposition: { type: String, trim: true, default: 'Workshop Inspection' },
    status: { type: String, enum: ['Reported', 'In Workshop', 'Restored', 'Melted'], default: 'Reported' },
    reportedBy: { type: ObjectId, ref: 'User', required: true },
  },
  schemaOptions,
);
damagedItemSchema.index({ branch: 1, status: 1, createdAt: -1 });

export const StockRequest = mongoose.model('StockRequest', stockRequestSchema);
export const StockAudit = mongoose.model('StockAudit', stockAuditSchema);
export const DamagedItem = mongoose.model('DamagedItem', damagedItemSchema);
