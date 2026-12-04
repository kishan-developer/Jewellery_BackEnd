import { can } from '../../middlewares/permissionMiddleware.js';
import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as categories from './category.service.js';

export const list = async (req, res) => {
  const items = await categories.listCategories(can(req.user, 'categories.manage'));
  return sendSuccess(res, { message: 'Categories fetched successfully.', data: { items } });
};

export const create = async (req, res) => {
  const data = await categories.createCategory(req.valid.body);
  return sendCreated(res, 'Category created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'category');
  const data = await categories.updateCategory(req.valid.params.id, req.valid.body);
  return sendSuccess(res, { message: 'Category updated successfully.', data });
};

export const remove = async (req, res) => {
  await categories.deleteCategory(req.valid.params.id);
  return sendNoContent(res, 'Category deleted successfully.');
};
