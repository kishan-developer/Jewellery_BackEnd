import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as offers from './offer.service.js';

export const listPublic = async (req, res) => {
  const items = await offers.listPublicOffers();
  return sendSuccess(res, { message: 'Active offers & coupons fetched successfully.', data: { items } });
};

export const listAll = async (req, res) => {
  const items = await offers.listAllOffers();
  return sendSuccess(res, { message: 'All offers & coupons fetched successfully.', data: { items } });
};

export const create = async (req, res) => {
  const data = await offers.createOffer(req.valid.body, req.user);
  return sendCreated(res, 'Offer / coupon created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'offer');
  const data = await offers.updateOffer(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'Offer / coupon updated successfully.', data });
};

export const remove = async (req, res) => {
  await offers.deleteOffer(req.valid.params.id, req.user);
  return sendNoContent(res, 'Offer / coupon deleted successfully.');
};

export const validateCode = async (req, res) => {
  const data = await offers.validateAndCalculateOffer(req.valid.body);
  return sendSuccess(res, { message: `Coupon "${data.code}" applied successfully.`, data });
};
