import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

export const REVIEW_STATUSES = ['Approved', 'Pending', 'Hidden'];

const reviewSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewerName: { type: String, required: true, trim: true },
    reviewerEmail: { type: String, trim: true, lowercase: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, trim: true, default: '' },
    comment: { type: String, required: true, trim: true },
    verifiedPurchase: { type: Boolean, default: false },
    status: { type: String, enum: REVIEW_STATUSES, default: 'Approved', index: true },
    adminReply: { type: String, trim: true, default: '' },
    adminRepliedAt: { type: Date, default: null },
    repliedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  schemaOptions,
);

reviewSchema.index({ product: 1, status: 1, createdAt: -1 });
reviewSchema.index({ createdAt: -1 });

export const Review = model('Review', reviewSchema);
