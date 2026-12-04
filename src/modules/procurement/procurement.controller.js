import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './procurement.service.js';

export const listSuppliers = async (req, res) => {
  const result = await service.listSuppliers(req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} supplier(s).`, data: result });
};

export const createSupplier = async (req, res) => {
  const doc = await service.createSupplier(req.valid.body, req.user);
  sendCreated(res, `Supplier "${doc.name}" created successfully.`, doc);
};

export const updateSupplier = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'supplier');
  const doc = await service.updateSupplier(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Supplier "${doc.name}" updated successfully.`, data: doc });
};

export const deleteSupplier = async (req, res) => {
  await service.deleteSupplier(req.valid.params.id, req.user);
  sendNoContent(res, 'Supplier deleted successfully.');
};

export const listPurchases = async (req, res) => {
  const result = await service.listPurchases(req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} purchase order(s).`, data: result });
};

export const createPurchase = async (req, res) => {
  const doc = await service.createPurchase(req.valid.body, req.user);
  sendCreated(res, `Purchase order ${doc.poNumber} created successfully.`, doc);
};

export const updatePurchaseStatus = async (req, res) => {
  const doc = await service.updatePurchaseStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Purchase order ${doc.poNumber} updated to ${doc.status}.`, data: doc });
};
