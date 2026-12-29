import bcrypt from 'bcrypt';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { escapeRegex, paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Session } from '../auth/session.model.js';
import { Branch } from '../branches/branch.model.js';
import { derivePermissionsFromSidebarPages, sanitizeSidebarPages } from '../roles/role.constants.js';
import { Role } from '../roles/role.model.js';
import { assertCanGrant } from '../roles/role.service.js';
import { User } from './user.model.js';

const populate = [
  { path: 'role', select: 'name label permissions sidebarPages' },
  { path: 'branch', select: 'name code' },
];

export const hashPassword = (password) => bcrypt.hash(password, 12);

async function assertAssignable(actor, roleId, branchId) {
  const role = await Role.findById(roleId);
  if (!role) throw new ApiError(422, 'Unknown role');
  assertCanGrant(actor, role.permissions);
  if (branchId && !(await Branch.exists({ _id: branchId }))) throw new ApiError(422, 'Unknown branch');
}

async function findManageable(id, actor) {
  const user = await User.findOne({ _id: id, deletedAt: null }).populate('role');
  if (!user) throw notFound('User');
  assertCanGrant(actor, user.role.permissions);
  return user;
}

export function listUsers({ role, branch, q, ...page }) {
  const search = q && new RegExp(escapeRegex(q), 'i');
  return paginate(
    User,
    { deletedAt: null, ...(role && { role }), ...(branch && { branch }), ...(search && { $or: [{ name: search }, { email: search }] }) },
    page,
    { populate, lean: true },
  );
}

export async function getUser(id) {
  const user = await User.findOne({ _id: id, deletedAt: null }).populate(populate).lean();
  if (!user) throw notFound('User');
  return user;
}

export async function createUser({ password, ...data }, actor) {
  await assertAssignable(actor, data.role, data.branch);
  const cleanPages = Array.isArray(data.sidebarPages) ? sanitizeSidebarPages(data.sidebarPages) : null;
  if (cleanPages) {
    assertCanGrant(actor, derivePermissionsFromSidebarPages(cleanPages));
  }
  if (await User.exists({ email: data.email.toLowerCase(), deletedAt: null })) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }
  const user = await User.create({
    ...data,
    ...(cleanPages ? { sidebarPages: cleanPages } : {}),
    passwordHash: await hashPassword(password),
  });
  invalidateCache('analytics:');
  await recordAudit({ actor, action: 'user.create', entity: 'user', entityId: user._id, after: data });
  return user.populate(populate);
}

export async function updateUser(id, { password, ...data }, actor) {
  const user = await findManageable(id, actor);
  if (data.role || data.branch) await assertAssignable(actor, data.role ?? user.role._id, data.branch);
  if (Array.isArray(data.sidebarPages)) {
    data.sidebarPages = sanitizeSidebarPages(data.sidebarPages);
    assertCanGrant(actor, derivePermissionsFromSidebarPages(data.sidebarPages));
  }
  if (data.isActive === false && String(user._id) === String(actor._id)) {
    throw new ApiError(409, 'You cannot deactivate your own account.');
  }
  if (data.email && data.email.toLowerCase() !== user.email) {
    if (await User.exists({ email: data.email.toLowerCase(), _id: { $ne: user._id }, deletedAt: null })) {
      throw new ApiError(409, 'Another account is already using this email address.');
    }
  }

  Object.assign(user, data);
  if (password) user.passwordHash = await hashPassword(password);
  await user.save();
  invalidateCache('analytics:');
  invalidateCache('settings:');
  if (password || data.isActive === false) await Session.updateMany({ user: id, revokedAt: null }, { revokedAt: new Date() });
  await recordAudit({
    actor,
    action: 'user.update',
    entity: 'user',
    entityId: user._id,
    after: { ...data, ...(password && { password: '[changed]' }) },
  });
  return user.populate(populate);
}

export async function deleteUser(id, actor) {
  const user = await findManageable(id, actor);
  if (String(user._id) === String(actor._id)) throw new ApiError(409, 'You cannot delete your own account.');
  user.isActive = false;
  user.deletedAt = new Date();
  await user.save();
  invalidateCache('analytics:');
  invalidateCache('settings:');
  await Session.updateMany({ user: id, revokedAt: null }, { revokedAt: new Date() });
  await recordAudit({ actor, action: 'user.delete', entity: 'user', entityId: user._id });
}
