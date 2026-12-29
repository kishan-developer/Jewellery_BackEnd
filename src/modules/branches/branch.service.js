import { can } from '../../middlewares/permissionMiddleware.js';
import { notFound } from '../../utils/ApiError.js';
import { getSettings } from '../settings/setting.service.js';
import { Branch } from './branch.model.js';
import { ensureAndSyncPrimaryLocation } from './branchStoreSync.js';

export async function listBranches(user) {
  if (can(user, 'branches.access-all') || !user?.branch) {
    const store = await getSettings().catch(() => null);
    await ensureAndSyncPrimaryLocation(store).catch(() => {});
  }
  return Branch.find(can(user, 'branches.access-all') || !user?.branch ? {} : { _id: user.branch }).sort({ name: 1 });
}

export const createBranch = (data) => Branch.create(data);

export async function updateBranch(id, data) {
  const branch = await Branch.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  if (!branch) throw notFound('Branch');
  return branch;
}
