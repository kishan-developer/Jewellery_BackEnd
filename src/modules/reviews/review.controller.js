import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as reviews from './review.service.js';

export const listByProduct = async (req, res) => {
  const data = await reviews.listProductReviews(req.valid.params.productKey, req.valid.query);
  return sendSuccess(res, { message: 'Product reviews fetched successfully.', data });
};

export const createForProduct = async (req, res) => {
  const data = await reviews.createProductReview(req.valid.params.productKey, req.valid.body, req.user);
  return sendCreated(res, 'Thank you! Your review has been submitted.', data);
};

export const listAdmin = async (req, res) => {
  const data = await reviews.listAdminReviews(req.valid.query);
  return sendSuccess(res, { message: 'Reviews fetched successfully.', data });
};

export const updateAdmin = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'review');
  const data = await reviews.updateAdminReview(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'Review updated successfully.', data });
};

export const removeAdmin = async (req, res) => {
  await reviews.deleteAdminReview(req.valid.params.id, req.user);
  return sendNoContent(res, 'Review deleted successfully.');
};
