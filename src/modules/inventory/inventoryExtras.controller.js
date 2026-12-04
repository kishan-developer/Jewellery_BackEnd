import { assertNonEmptyPayload, sendCreated, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './inventoryExtras.service.js';

export const listRequests = async (req, res) => {
  const result = await service.listStockRequests(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} stock request(s).`, data: result });
};

export const createRequest = async (req, res) => {
  const doc = await service.createStockRequest(req.valid.body, req.user);
  sendCreated(res, `Stock request ${doc.requestCode} submitted successfully.`, doc);
};

export const updateRequestStatus = async (req, res) => {
  const doc = await service.updateStockRequestStatus(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Stock request ${doc.requestCode} marked as ${doc.status}.`, data: doc });
};

export const listAudits = async (req, res) => {
  const result = await service.listStockAudits(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} physical stock audit(s).`, data: result });
};

export const createAudit = async (req, res) => {
  const doc = await service.createStockAudit(req.valid.body, req.user);
  sendCreated(
    res,
    `Stock audit ${doc.auditCode} saved (${doc.matchedCount} matched, ${doc.discrepancyCount} discrepancies).`,
    doc,
  );
};

export const listDamaged = async (req, res) => {
  const result = await service.listDamagedItems(req.user, req.valid.query);
  sendSuccess(res, { message: `Fetched ${result.items.length} damaged jewellery case(s).`, data: result });
};

export const createDamaged = async (req, res) => {
  const doc = await service.createDamagedItem(req.valid.body, req.user);
  sendCreated(res, `Damaged case ${doc.caseCode} logged successfully.`, doc);
};

export const updateDamaged = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'damaged jewellery case');
  const doc = await service.updateDamagedItem(req.valid.params.id, req.valid.body, req.user);
  sendSuccess(res, { message: `Damaged case ${doc.caseCode} updated successfully.`, data: doc });
};
