import { Schema, model } from 'mongoose';
import { schemaOptions } from '../../utils/schema.js';

const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    entity: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
  },
  { ...schemaOptions, timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ entity: 1, entityId: 1, createdAt: -1 });

export const AuditLog = model('AuditLog', auditLogSchema);
