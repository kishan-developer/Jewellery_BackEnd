import { derivePermissionsFromSidebarPages } from '../modules/roles/role.constants.js';
import { ApiError } from '../utils/ApiError.js';

export const can = (user, permission) => {
  if (!user?.role) return false;
  if (user.role.permissions?.includes('*')) return true;
  if (Array.isArray(user.sidebarPages)) {
    return derivePermissionsFromSidebarPages(user.sidebarPages).includes(permission);
  }
  return Boolean(user.role.permissions?.includes(permission));
};

export const requirePermission = (...permissions) => (req, res, next) => {
  if (!permissions.every((permission) => can(req.user, permission))) {
    throw new ApiError(403, 'You do not have permission to do this');
  }
  next();
};

export const branchFilter = (user) =>
  can(user, 'branches.access-all') || !user?.branch ? {} : { branch: user.branch };

export function assertBranchAccess(user, branchId) {
  if (!can(user, 'branches.access-all') && user?.branch && String(user.branch) !== String(branchId)) {
    throw new ApiError(403, 'You do not have access to this branch');
  }
}
