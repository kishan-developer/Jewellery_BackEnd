import { assertNonEmptyPayload, sendCreated, sendSuccess } from '../../utils/apiResponse.js';
import * as inventory from './inventory.service.js';

export const listWarehouses = async (req, res) => {
  const items = await inventory.listWarehouses(req.user);
  return sendSuccess(res, { message: 'Warehouses fetched successfully.', data: { items } });
};

export const createWarehouse = async (req, res) => {
  const data = await inventory.createWarehouse(req.valid.body, req.user);
  return sendCreated(res, 'Warehouse created successfully.', data);
};

export const updateWarehouse = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'warehouse');
  const data = await inventory.updateWarehouse(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'Warehouse updated successfully.', data });
};

export const listStock = async (req, res) => {
  const data = await inventory.listStock(req.valid.query, req.user);
  return sendSuccess(res, { message: 'Vault stock fetched successfully.', data });
};

export const listMovements = async (req, res) => {
  const data = await inventory.listMovements(req.valid.query, req.user);
  return sendSuccess(res, { message: 'Stock movement ledger fetched successfully.', data });
};

export const stockIn = async (req, res) => {
  const data = await inventory.stockIn(req.valid.body, req.user);
  return sendCreated(res, 'Stock added to warehouse successfully.', data);
};

export const stockOut = async (req, res) => {
  const data = await inventory.stockOut(req.valid.body, req.user);
  return sendCreated(res, 'Stock deducted from warehouse successfully.', data);
};

export const adjust = async (req, res) => {
  const data = await inventory.adjustStock(req.valid.body, req.user);
  return sendCreated(res, 'Stock adjustment recorded successfully.', data);
};

export const transfer = async (req, res) => {
  const data = await inventory.transferStock(req.valid.body, req.user);
  return sendCreated(res, 'Stock transfer completed successfully.', data);
};
