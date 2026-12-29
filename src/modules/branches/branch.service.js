import { can } from '../../middlewares/permissionMiddleware.js';
import { notFound } from '../../utils/ApiError.js';
import { Branch } from './branch.model.js';

export const listBranches = (user) =>
  Branch.find(can(user, 'branches.access-all') || !user?.branch ? {} : { _id: user.branch }).sort({ name: 1 });

export const createBranch = (data) => Branch.create(data);

export async function updateBranch(id, data) {
  const branch = await Branch.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
  if (!branch) throw notFound('Branch');
  return branch;
}
