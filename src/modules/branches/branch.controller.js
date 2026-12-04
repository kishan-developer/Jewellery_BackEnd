import { assertNonEmptyPayload, sendCreated, sendSuccess } from '../../utils/apiResponse.js';
import * as branches from './branch.service.js';

export const list = async (req, res) => {
  const items = await branches.listBranches(req.user);
  return sendSuccess(res, { message: 'Branches fetched successfully.', data: { items } });
};

export const create = async (req, res) => {
  const data = await branches.createBranch(req.valid.body);
  return sendCreated(res, 'Branch created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'branch');
  const data = await branches.updateBranch(req.valid.params.id, req.valid.body);
  return sendSuccess(res, { message: 'Branch updated successfully.', data });
};
