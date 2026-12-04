import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './customer.service.js';

export const listAddresses = async (req, res) => {
  const result = await service.listAddresses(req.user);
  sendSuccess(res, { message: `Fetched ${result.items.length} saved address(es).`, data: result });
};

export const createAddress = async (req, res) => {
  const doc = await service.createAddress(req.valid.body, req.user);
  sendCreated(res, `Address "${doc.label}" saved successfully.`, doc);
};

export const updateAddress = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'address');
  const doc = await service.updateAddress(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Address "${doc.label}" updated successfully.`, data: doc });
};

export const deleteAddress = async (req, res) => {
  await service.deleteAddress(req.valid.params.id, req.user);
  sendNoContent(res, 'Address removed successfully.');
};

export const getWishlist = async (req, res) => {
  const result = await service.getWishlist(req.user);
  sendSuccess(res, { message: `Fetched ${result.items.length} wishlist item(s).`, data: result });
};

export const addToWishlist = async (req, res) => {
  const result = await service.addToWishlist(req.valid.params.productId, req.body, req.user);
  sendCreated(res, 'Item added to wishlist.', result);
};

export const removeFromWishlist = async (req, res) => {
  const result = await service.removeFromWishlist(req.valid.params.productId, req.user);
  sendSuccess(res, { message: 'Item removed from wishlist.', data: result });
};

export const listGoldSchemes = async (req, res) => {
  const result = await service.listGoldSchemes(req.user);
  sendSuccess(res, { message: `Fetched ${result.items.length} gold saving scheme(s).`, data: result });
};

export const createGoldScheme = async (req, res) => {
  const doc = await service.createGoldScheme(req.valid.body, req.user);
  sendCreated(res, `Enrolled in ${doc.planName} (${doc.enrollmentId}).`, doc);
};

export const payInstallment = async (req, res) => {
  const doc = await service.payGoldSchemeInstallment(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Installment #${doc.paidInstallments} recorded for ${doc.enrollmentId}.`, data: doc });
};

export const listTickets = async (req, res) => {
  const result = await service.listSupportTickets(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} support ticket(s).`, data: result });
};

export const createTicket = async (req, res) => {
  const doc = await service.createSupportTicket(req.valid.body, req.user);
  sendCreated(res, `Support ticket ${doc.ticketCode} raised successfully.`, doc);
};

export const updateTicket = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'support ticket');
  const doc = await service.updateSupportTicket(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Support ticket ${doc.ticketCode} updated successfully.`, data: doc });
};
