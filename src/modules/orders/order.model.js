import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

export const ORDER_STATUSES = ['Processing', 'Shipped', 'Delivered', 'Returned', 'Cancelled'];
export const ORDER_CHANNELS = ['online'];
export const PAYMENT_METHODS = ['Razorpay', 'UPI', 'Card', 'Cash', 'NetBanking'];
export const PAYMENT_STATUSES = ['Paid', 'Pending', 'Failed', 'Refunded'];

const orderLineSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    metalType: { type: String, required: true },
    purity: { type: String, required: true },
    netWeight: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    ratePerGram: { type: Number, required: true, min: 0 },
    metalValue: { type: Number, required: true, min: 0 },
    makingCharges: { type: Number, required: true, min: 0 },
    stoneCharges: { type: Number, default: 0, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    gst: { type: Number, required: true, min: 0 },
    unitTotal: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    channel: { type: String, enum: ORDER_CHANNELS, default: 'online' },
    status: { type: String, enum: ORDER_STATUSES, default: 'Processing' },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'UPI' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'Paid' },
    paymentGateway: {
      provider: { type: String, trim: true },
      razorpayOrderId: { type: String, trim: true },
      razorpayPaymentId: { type: String, trim: true },
      razorpaySignature: { type: String, trim: true },
      verifiedAt: { type: Date },
    },
    customer: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, trim: true },
    customerPhone: { type: String, trim: true },
    customerCity: { type: String, trim: true, default: '' },
    shippingAddress: { type: String, trim: true },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    warehouse: { type: Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    lines: { type: [orderLineSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    gstTotal: { type: Number, required: true, min: 0 },
    discountTotal: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, trim: true, uppercase: true, default: null },
    offerId: { type: Schema.Types.ObjectId, ref: 'Offer', default: null },
    grandTotal: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  schemaOptions,
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ branch: 1, createdAt: -1 });
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ channel: 1, createdAt: -1 });

export const Order = model('Order', orderSchema);
