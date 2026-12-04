import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    revokedAt: { type: Date, default: null },
    userAgent: String,
    ip: String,
  },
  schemaOptions,
);

export const Session = model('Session', sessionSchema);
