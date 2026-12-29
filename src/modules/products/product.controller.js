import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as products from './product.service.js';

export const list = async (req, res) => {
  const data = await products.listProducts(req.valid.query, req.user);
  return sendSuccess(res, { message: 'Products fetched successfully.', data });
};

export const get = async (req, res) => {
  const data = await products.getProduct(req.valid.params.id, req.user);
  return sendSuccess(res, { message: 'Product fetched successfully.', data });
};

export const getBySlug = async (req, res) => {
  const data = await products.getProductBySlug(req.valid.params.slug, req.user);
  return sendSuccess(res, { message: 'Product fetched successfully.', data });
};

export const lookup = async (req, res) => {
  const data = await products.lookupProduct(req.valid.params.code, req.user);
  return sendSuccess(res, { message: 'Product lookup succeeded.', data });
};

export const create = async (req, res) => {
  const data = await products.createProduct(req.valid.body, req.user);
  return sendCreated(res, 'Product created successfully.', data);
};

export const bulkCreate = async (req, res) => {
  const data = await products.bulkCreateProducts(req.valid.body, req.user);
  return sendSuccess(res, {
    status: data.createdCount > 0 && data.updatedCount === 0 && data.failedCount === 0 && data.skippedCount === 0 ? 201 : 200,
    message: `Bulk import finished: ${data.createdCount} created, ${data.updatedCount} updated, ${data.skippedCount} skipped, ${data.failedCount} failed.`,
    data,
  });
};

export const bulkLookup = async (req, res) => {
  const data = await products.bulkLookupProducts(req.valid.body.codes, req.user);
  return sendSuccess(res, { message: 'Bulk product lookup completed.', data });
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'product');
  const data = await products.updateProduct(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'Product updated successfully.', data });
};

export const remove = async (req, res) => {
  const force = req.valid.query?.force === 'true' || req.valid.query?.force === '1';
  await products.deleteProduct(req.valid.params.id, req.user, { force });
  return sendNoContent(res, 'Product deleted successfully.');
};
