import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as users from './user.service.js';

export const list = async (req, res) => {
  const data = await users.listUsers(req.valid.query);
  return sendSuccess(res, { message: 'Users fetched successfully.', data });
};

export const get = async (req, res) => {
  const data = await users.getUser(req.valid.params.id);
  return sendSuccess(res, { message: 'User details fetched successfully.', data });
};

export const create = async (req, res) => {
  const data = await users.createUser(req.valid.body, req.user);
  return sendCreated(res, 'User account created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'user');
  const data = await users.updateUser(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'User account updated successfully.', data });
};

export const remove = async (req, res) => {
  await users.deleteUser(req.valid.params.id, req.user);
  return sendNoContent(res, 'User account deleted successfully.');
};
