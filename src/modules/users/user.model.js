import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
    sidebarPages: { type: [String], default: null },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
  },
  {
    ...schemaOptions,
    toJSON: {
      versionKey: false,
      transform(doc, json) {
        delete json.passwordHash;
        return json;
      },
    },
  },
);

export const User = model('User', userSchema);
