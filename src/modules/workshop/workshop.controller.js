import { sendCreated, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './workshop.service.js';

export const listRepairs = async (req, res) => {
  const result = await service.listRepairs(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} repair order(s).`, data: result });
};

export const createRepair = async (req, res) => {
  const doc = await service.createRepair(req.valid.body, req.user);
  sendCreated(res, `Repair order ${doc.jobCode} logged successfully.`, doc);
};

export const updateRepairStatus = async (req, res) => {
  const doc = await service.updateRepairStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Repair order ${doc.jobCode} updated to ${doc.status}.`, data: doc });
};

export const listExchanges = async (req, res) => {
  const result = await service.listExchanges(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} gold exchange record(s).`, data: result });
};

export const createExchange = async (req, res) => {
  const doc = await service.createExchange(req.valid.body, req.user);
  sendCreated(res, `Old gold exchange ${doc.exchangeCode} recorded successfully.`, doc);
};

export const updateExchangeStatus = async (req, res) => {
  const doc = await service.updateExchangeStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Exchange ${doc.exchangeCode} updated to ${doc.status}.`, data: doc });
};

export const listCustomRequests = async (req, res) => {
  const result = await service.listCustomRequests(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} custom jewellery request(s).`, data: result });
};

export const createCustomRequest = async (req, res) => {
  const doc = await service.createCustomRequest(req.valid.body, req.user);
  sendCreated(res, `Custom jewellery request ${doc.requestCode} submitted successfully.`, doc);
};

export const updateCustomRequestStatus = async (req, res) => {
  const doc = await service.updateCustomRequestStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Custom request ${doc.requestCode} updated to ${doc.status}.`, data: doc });
};
