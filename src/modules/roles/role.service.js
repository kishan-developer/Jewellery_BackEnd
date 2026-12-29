import { can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { recordAudit } from '../audit/audit.service.js';
import { User } from '../users/user.model.js';
import {
  ALLOWED_ROLE_NAMES,
  SYSTEM_ROLES,
  derivePermissionsFromSidebarPages,
  sanitizeSidebarPages,
} from './role.constants.js';
import { Role } from './role.model.js';

// Existing roles keep their stored permissions, so edits made through the API survive restarts.
// Deprecated extra roles are migrated to manager and removed so only admin, manager, and customer remain.
export async function seedSystemRoles() {
  await Promise.all(
    SYSTEM_ROLES.map(async ({ name, label, permissions, sidebarPages }) => {
      await Role.updateOne(
        { name },
        { $setOnInsert: { label, permissions, sidebarPages, isSystem: true } },
        { upsert: true },
      );
      await Role.updateOne(
        { name, $or: [{ sidebarPages: { $exists: false } }, { sidebarPages: null }] },
        { $set: { sidebarPages } },
      );
    }),
  );

  const deprecatedRoles = await Role.find({ name: { $nin: ALLOWED_ROLE_NAMES } }).lean();
  if (deprecatedRoles.length > 0) {
    const managerRole = await Role.findOne({ name: 'manager' }).lean();
    if (managerRole?._id) {
      await User.updateMany(
        { role: { $in: deprecatedRoles.map((r) => r._id) } },
        { $set: { role: managerRole._id } },
      );
    }
    await Role.deleteMany({ _id: { $in: deprecatedRoles.map((r) => r._id) } });
  }
}

// Nobody may hand out access they do not hold themselves.
export function assertCanGrant(actor, permissions) {
  if (permissions.some((permission) => !can(actor, permission))) {
    throw new ApiError(403, 'You cannot grant more access than your own');
  }
}

export const listRoles = () => Role.find({ name: { $in: ALLOWED_ROLE_NAMES } }).sort({ name: 1 });

export async function createRole(data, actor) {
  const sidebarPages = Array.isArray(data.sidebarPages) ? sanitizeSidebarPages(data.sidebarPages) : [];
  const permissions = Array.from(
    new Set([...(data.permissions ?? []), ...derivePermissionsFromSidebarPages(sidebarPages)]),
  );
  assertCanGrant(actor, permissions);
  const payload = { ...data, permissions, sidebarPages };
  const role = await Role.create(payload);
  await recordAudit({ actor, action: 'role.create', entity: 'role', entityId: role._id, after: payload });
  return role;
}

export async function updateRole(id, data, actor) {
  const role = await Role.findById(id);
  if (!role) throw notFound('Role');
  if (role.name === 'admin') throw new ApiError(403, 'The admin role cannot be changed');

  const nextPayload = { ...data };
  if (Array.isArray(data.sidebarPages)) {
    const cleanPages = sanitizeSidebarPages(data.sidebarPages);
    const derived = derivePermissionsFromSidebarPages(cleanPages);
    nextPayload.sidebarPages = cleanPages;
    nextPayload.permissions = Array.isArray(data.permissions)
      ? Array.from(new Set([...data.permissions, ...derived]))
      : derived;
  }

  assertCanGrant(actor, [...role.permissions, ...(nextPayload.permissions ?? [])]);
  const before = { label: role.label, permissions: [...role.permissions], sidebarPages: [...(role.sidebarPages ?? [])] };
  Object.assign(role, nextPayload);
  await role.save();
  await recordAudit({ actor, action: 'role.update', entity: 'role', entityId: role._id, before, after: nextPayload });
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
