import { paginate } from '../../utils/schema.js';
import { AuditLog } from './auditLog.model.js';

export const recordAudit = ({ actor, action, entity, entityId, branch, before, after }, session) =>
  AuditLog.create([{ actor: actor?._id, action, entity, entityId, branch, before, after }], { session });

export const listAuditLogs = ({ entity, entityId, actor, ...page }) =>
  paginate(
    AuditLog,
    { ...(entity && { entity }), ...(entityId && { entityId }), ...(actor && { actor }) },
    page,
    { populate: [{ path: 'actor', select: 'name email' }], lean: true },
  );
