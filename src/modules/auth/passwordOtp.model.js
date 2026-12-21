import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const passwordOtpSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    verifiedAt: { type: Date, default: null },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  schemaOptions,
);

passwordOtpSchema.index({ email: 1, usedAt: 1, createdAt: -1 });

export const PasswordOtp = model('PasswordOtp', passwordOtpSchema);
