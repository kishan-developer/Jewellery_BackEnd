import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const notificationSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    detail: { type: String, trim: true, default: '' },
    category: { type: String, enum: ['Inventory', 'Rates', 'Sales', 'Workshop', 'Finance', 'System'], default: 'System' },
    unread: { type: Boolean, default: true },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  },
  schemaOptions,
);

notificationSchema.index({ unread: 1, createdAt: -1 });
notificationSchema.index({ createdAt: -1 });

export const Notification = model('Notification', notificationSchema);
