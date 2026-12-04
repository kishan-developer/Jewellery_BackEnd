import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import { PERMISSIONS } from './role.constants.js';
import * as roles from './role.service.js';

export const list = async (req, res) => {
  const items = await roles.listRoles();
  return sendSuccess(res, { message: 'Roles fetched successfully.', data: { items } });
};

export const permissions = (req, res) =>
  sendSuccess(res, { message: 'Permissions fetched successfully.', data: { items: PERMISSIONS } });

export const create = async (req, res) => {
  const data = await roles.createRole(req.valid.body, req.user);
  return sendCreated(res, 'Role created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'role');
  const data = await roles.updateRole(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'Role updated successfully.', data });
};

export const remove = async (req, res) => {
  await roles.deleteRole(req.valid.params.id, req.user);
  return sendNoContent(res, 'Role deleted successfully.');
};
