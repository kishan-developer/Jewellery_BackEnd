import { can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { recordAudit } from '../audit/audit.service.js';
import { User } from '../users/user.model.js';
import { SYSTEM_ROLES } from './role.constants.js';
import { Role } from './role.model.js';

// Existing roles keep their stored permissions, so edits made through the API survive restarts.
export const seedSystemRoles = () =>
  Promise.all(
    SYSTEM_ROLES.map(({ name, label, permissions }) =>
      Role.updateOne({ name }, { $setOnInsert: { label, permissions, isSystem: true } }, { upsert: true }),
    ),
  );

// Nobody may hand out access they do not hold themselves.
export function assertCanGrant(actor, permissions) {
  if (permissions.some((permission) => !can(actor, permission))) {
    throw new ApiError(403, 'You cannot grant more access than your own');
  }
}

export const listRoles = () => Role.find().sort({ isSystem: -1, name: 1 });

export async function createRole(data, actor) {
  assertCanGrant(actor, data.permissions);
  const role = await Role.create(data);
  await recordAudit({ actor, action: 'role.create', entity: 'role', entityId: role._id, after: data });
  return role;
}

export async function updateRole(id, data, actor) {
  const role = await Role.findById(id);
  if (!role) throw notFound('Role');
  if (role.name === 'admin') throw new ApiError(403, 'The admin role cannot be changed');
  assertCanGrant(actor, [...role.permissions, ...(data.permissions ?? [])]);
  const before = { label: role.label, permissions: [...role.permissions] };
  Object.assign(role, data);
  await role.save();
  await recordAudit({ actor, action: 'role.update', entity: 'role', entityId: role._id, before, after: data });
  return role;
}

export async function deleteRole(id, actor) {
  const role = await Role.findById(id);
  if (!role) throw notFound('Role');
  if (role.isSystem) throw new ApiError(403, 'Built-in roles cannot be deleted');
  if (await User.exists({ role: id })) throw new ApiError(409, 'Role is still assigned to users');
  await role.deleteOne();
  await recordAudit({ actor, action: 'role.delete', entity: 'role', entityId: role._id, before: role.toJSON() });
}
