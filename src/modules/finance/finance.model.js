import mongoose from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const { ObjectId } = mongoose.Schema.Types;

const expenseSchema = new mongoose.Schema(
  {
    expenseCode: { type: String, required: true, unique: true, trim: true },
    kind: { type: String, enum: ['expense', 'request'], default: 'expense' },
    party: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: 'Operations' },
    channel: { type: String, trim: true, default: 'NEFT' },
    amount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['Pending', 'Approved', 'Settled', 'Rejected'], default: 'Settled' },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  schemaOptions,
);
expenseSchema.index({ kind: 1, status: 1, createdAt: -1 });

const cashBookSchema = new mongoose.Schema(
  {
    entryCode: { type: String, required: true, unique: true, trim: true },
    direction: { type: String, enum: ['in', 'out'], required: true },
    party: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    amount: { type: Number, required: true, min: 1 },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    recordedBy: { type: ObjectId, ref: 'User', required: true },
  },
  schemaOptions,
);
cashBookSchema.index({ branch: 1, createdAt: -1 });

const bankAccountSchema = new mongoose.Schema(
  {
    bank: { type: String, required: true, trim: true },
    accountNumberMasked: { type: String, required: true, trim: true },
    branch: { type: String, trim: true, default: '' },
    ifsc: { type: String, trim: true, default: '' },
    type: { type: String, trim: true, default: 'Current Account' },
    balance: { type: Number, default: 0 },
    isPrimary: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  schemaOptions,
);

const manualTransactionSchema = new mongoose.Schema(
  {
    txnCode: { type: String, required: true, unique: true, trim: true },
    date: { type: String, required: true, trim: true },
    party: { type: String, required: true, trim: true },
    paymentMethod: {
      type: String,
      enum: ['Razorpay', 'Cash', 'UPI', 'Card', 'Bank'],
      default: 'Cash',
    },
    channel: { type: String, trim: true, default: '' },
    type: {
      type: String,
      enum: ['Sale', 'Advance', 'Cash Receipt', 'Cash Outflow', 'Purchase', 'Expense', 'Refund'],
      default: 'Sale',
    },
    direction: { type: String, enum: ['in', 'out'], required: true },
    amount: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['Settled', 'Pending Balance', 'Pending', 'Refunded', 'Failed'],
      default: 'Settled',
    },
    referenceId: { type: String, trim: true, default: '' },
    receiptImage: { type: String, trim: true, default: '' },
    receiptImages: [{ type: String, trim: true }],
    notes: { type: String, trim: true, default: '' },
    branch: { type: ObjectId, ref: 'Branch', default: null },
    recordedBy: { type: ObjectId, ref: 'User', required: true },
  },
  schemaOptions,
);
manualTransactionSchema.index({ paymentMethod: 1, date: -1, createdAt: -1 });

export const Expense = mongoose.model('Expense', expenseSchema);
export const CashBookEntry = mongoose.model('CashBookEntry', cashBookSchema);
export const BankAccount = mongoose.model('BankAccount', bankAccountSchema);
export const ManualTransaction = mongoose.model('ManualTransaction', manualTransactionSchema);
