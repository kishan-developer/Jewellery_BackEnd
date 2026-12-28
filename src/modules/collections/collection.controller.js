import { can } from '../../middlewares/permissionMiddleware.js';
import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as collections from './collection.service.js';

export const list = async (req, res) => {
  const items = await collections.listCollections(can(req.user, 'categories.manage'));
  return sendSuccess(res, { message: 'Collections fetched successfully.', data: { items } });
};

export const create = async (req, res) => {
  const data = await collections.createCollection(req.valid.body);
  return sendCreated(res, 'Collection created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'collection');
  const data = await collections.updateCollection(req.valid.params.id, req.valid.body);
  return sendSuccess(res, { message: 'Collection updated successfully.', data });
};

export const remove = async (req, res) => {
  await collections.deleteCollection(req.valid.params.id);
  return sendNoContent(res, 'Collection deleted successfully.');
};
