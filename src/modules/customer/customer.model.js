import mongoose from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const { ObjectId } = mongoose.Schema.Types;

const addressSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true, trim: true },
    recipientName: { type: String, trim: true, default: '' },
    line1: { type: String, required: true, trim: true },
    city: { type: String, trim: true, default: 'Lucknow' },
    state: { type: String, trim: true, default: 'Uttar Pradesh' },
    pincode: { type: String, trim: true, default: '' },
    phone: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
  },
  schemaOptions,
);

const wishlistSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, unique: true },
    items: [
      {
        product: { type: ObjectId, ref: 'Product', default: null },
        productKey: { type: String, required: true, trim: true },
        name: { type: String, trim: true, default: '' },
        addedAt: { type: Date, default: Date.now },
      },
    ],
  },
  schemaOptions,
);

const installmentSchema = new mongoose.Schema(
  {
    monthLabel: { type: String, required: true, trim: true },
    paidAt: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: 1 },
    rate22kPer10g: { type: Number, required: true, min: 1 },
    gramsCredited: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['Paid', 'Upcoming'], default: 'Paid' },
  },
  { _id: false },
);

const goldSchemeSchema = new mongoose.Schema(
  {
    enrollmentId: { type: String, required: true, unique: true, trim: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    customerName: { type: String, trim: true, default: '' },
    planName: { type: String, trim: true, default: 'Swarna Samriddhi 11+1 Gold Plan' },
    monthlyAmount: { type: Number, required: true, min: 1000 },
    totalInstallments: { type: Number, default: 11, min: 6, max: 24 },
    paidInstallments: { type: Number, default: 0, min: 0 },
    bonusAmount: { type: Number, default: 0, min: 0 },
    accumulatedGrams22k: { type: Number, default: 0, min: 0 },
    nextDueDate: { type: Date, required: true },
    maturityDate: { type: Date, required: true },
    status: { type: String, enum: ['Active', 'Matured', 'Redeemed', 'Cancelled'], default: 'Active' },
    installments: { type: [installmentSchema], default: [] },
  },
  schemaOptions,
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketCode: { type: String, required: true, unique: true, trim: true },
    user: { type: ObjectId, ref: 'User', default: null, index: true },
    customerName: { type: String, trim: true, default: '' },
    customerEmail: { type: String, trim: true, default: '' },
    customerPhone: { type: String, trim: true, default: '' },
    subject: { type: String, required: true, trim: true },
    message: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'General' },
    status: { type: String, enum: ['Open', 'In Progress', 'Resolved', 'Closed'], default: 'Open' },
    resolutionNote: { type: String, trim: true, default: '' },
    adminEmailSent: { type: Boolean, default: false },
    adminEmailError: { type: String, trim: true, default: '' },
    whatsappDispatchStatus: {
      type: String,
      enum: ['link_ready', 'webhook_sent', 'webhook_failed'],
      default: 'link_ready',
    },
    adminWhatsappUrl: { type: String, trim: true, default: '' },
  },
  schemaOptions,
);
supportTicketSchema.index({ status: 1, createdAt: -1 });

export const Address = mongoose.model('Address', addressSchema);
export const Wishlist = mongoose.model('Wishlist', wishlistSchema);
export const GoldScheme = mongoose.model('GoldScheme', goldSchemeSchema);
export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
