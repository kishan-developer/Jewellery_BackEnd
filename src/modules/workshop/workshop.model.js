import mongoose from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const { ObjectId } = mongoose.Schema.Types;

const repairOrderSchema = new mongoose.Schema(
  {
    jobCode: { type: String, required: true, unique: true, trim: true },
    customer: { type: ObjectId, ref: 'User', default: null },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, trim: true, default: '' },
    itemDescription: { type: String, required: true, trim: true },
    goldsmith: { type: String, trim: true, default: 'Workshop Desk' },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    dueDate: { type: Date, default: null },
    estimate: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['Received', 'In Workshop', 'Ready for Pickup', 'Delivered', 'Cancelled'],
      default: 'Received',
    },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  schemaOptions,
);
repairOrderSchema.index({ branch: 1, status: 1, createdAt: -1 });

const exchangeRequestSchema = new mongoose.Schema(
  {
    exchangeCode: { type: String, required: true, unique: true, trim: true },
    customer: { type: ObjectId, ref: 'User', default: null },
    customerName: { type: String, required: true, trim: true },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    oldGoldDescription: { type: String, required: true, trim: true },
    weightGrams: { type: Number, min: 0, default: 0 },
    purity: { type: String, trim: true, default: '22K' },
    evaluatedValue: { type: Number, required: true, min: 0 },
    newOrderDescription: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['Pending Assay', 'Assay Verified', 'Completed', 'Cancelled'],
      default: 'Pending Assay',
    },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  schemaOptions,
);
exchangeRequestSchema.index({ branch: 1, status: 1, createdAt: -1 });

const customRequestSchema = new mongoose.Schema(
  {
    requestCode: { type: String, required: true, unique: true, trim: true },
    customer: { type: ObjectId, ref: 'User', required: true },
    customerName: { type: String, required: true, trim: true },
    designDescription: { type: String, required: true, trim: true },
    estimatedBudget: { type: String, trim: true, default: '' },
    preferredPurity: { type: String, trim: true, default: '22K Yellow Gold (916)' },
    quotedAmount: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['Submitted', 'Reviewing', 'Quoted', 'In Crafting', 'Completed', 'Cancelled'],
      default: 'Submitted',
    },
    notes: { type: String, trim: true, default: '' },
  },
  schemaOptions,
);
customRequestSchema.index({ customer: 1, createdAt: -1 });
customRequestSchema.index({ status: 1, createdAt: -1 });

export const RepairOrder = mongoose.model('RepairOrder', repairOrderSchema);
export const ExchangeRequest = mongoose.model('ExchangeRequest', exchangeRequestSchema);
export const CustomJewelleryRequest = mongoose.model('CustomJewelleryRequest', customRequestSchema);
