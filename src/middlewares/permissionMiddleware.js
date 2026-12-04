import { ApiError } from '../utils/ApiError.js';

export const can = (user, permission) =>
  Boolean(user) && (user.role.permissions.includes('*') || user.role.permissions.includes(permission));

export const requirePermission = (...permissions) => (req, res, next) => {
  if (!permissions.every((permission) => can(req.user, permission))) {
    throw new ApiError(403, 'You do not have permission to do this');
  }
  next();
};

export const branchFilter = (user) => (can(user, 'branches.access-all') ? {} : { branch: user.branch ?? null });

export function assertBranchAccess(user, branchId) {
  if (!can(user, 'branches.access-all') && String(user.branch) !== String(branchId)) {
    throw new ApiError(403, 'You do not have access to this branch');
  }
}
