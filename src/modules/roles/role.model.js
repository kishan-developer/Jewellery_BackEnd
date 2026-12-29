import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const roleSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, lowercase: true, trim: true },
    label: { type: String, required: true, trim: true },
    permissions: { type: [String], default: [] },
    sidebarPages: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false },
  },
  schemaOptions,
);

export const Role = model('Role', roleSchema);
