import crypto from 'node:crypto';
import { assertBranchAccess, branchFilter, can } from '../../middlewares/permissionMiddleware.js';
import { notFound } from '../../utils/ApiError.js';
import { paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { CustomJewelleryRequest, ExchangeRequest, RepairOrder } from './workshop.model.js';

const suffix = () => crypto.randomBytes(2).toString('hex').toUpperCase();

// ── Repairs ─────────────────────────────────────────────────────────────────
export function listRepairs(actor, { status, ...page }) {
  const filter = { ...branchFilter(actor), ...(status && { status }) };
  return paginate(RepairOrder, filter, page, { lean: true });
}

export async function createRepair(data, actor) {
  const branch = data.branch ?? (can(actor, 'branches.access-all') ? null : actor.branch ?? null);
  if (branch) assertBranchAccess(actor, branch);
  const doc = await RepairOrder.create({
    jobCode: `REP-${Date.now().toString().slice(-4)}-${suffix()}`,
    ...data,
    branch,
    createdBy: actor._id,
  });
  await recordAudit({ actor, action: 'repair.create', entity: 'repair', entityId: doc._id, branch, after: doc.toJSON() });
  return doc;
}

export async function updateRepairStatus(id, data, actor) {
  const doc = await RepairOrder.findById(id);
  if (!doc) throw notFound('Repair order');
  if (doc.branch) assertBranchAccess(actor, doc.branch);
  const before = { status: doc.status };
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({ actor, action: 'repair.status', entity: 'repair', entityId: doc._id, branch: doc.branch, before, after: data });
  return doc;
}

// ── Old-Gold Exchanges ──────────────────────────────────────────────────────
export function listExchanges(actor, { status, ...page }) {
  const filter = { ...branchFilter(actor), ...(status && { status }) };
  return paginate(ExchangeRequest, filter, page, { lean: true });
}

export async function createExchange(data, actor) {
  const branch = data.branch ?? (can(actor, 'branches.access-all') ? null : actor.branch ?? null);
  if (branch) assertBranchAccess(actor, branch);
  const doc = await ExchangeRequest.create({
    exchangeCode: `EXC-${Date.now().toString().slice(-4)}-${suffix()}`,
    ...data,
    branch,
    createdBy: actor._id,
  });
  await recordAudit({ actor, action: 'exchange.create', entity: 'exchange', entityId: doc._id, branch, after: doc.toJSON() });
  return doc;
}

export async function updateExchangeStatus(id, data, actor) {
  const doc = await ExchangeRequest.findById(id);
  if (!doc) throw notFound('Exchange request');
  if (doc.branch) assertBranchAccess(actor, doc.branch);
  const before = { status: doc.status };
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({ actor, action: 'exchange.status', entity: 'exchange', entityId: doc._id, branch: doc.branch, before, after: data });
  return doc;
}

// ── Custom Jewellery Requests ───────────────────────────────────────────────
export function listCustomRequests(actor, { status, ...page }) {
  const isStaff = can(actor, 'workshop.read');
  const filter = {
    ...(isStaff ? {} : { customer: actor._id }),
    ...(status && { status }),
  };
  return paginate(CustomJewelleryRequest, filter, page, { lean: true });
}

export async function createCustomRequest(data, actor) {
  const doc = await CustomJewelleryRequest.create({
    requestCode: `CUS-${Date.now().toString().slice(-4)}-${suffix()}`,
    customer: actor._id,
    customerName: actor.name || actor.email || 'Customer',
    ...data,
  });
  await recordAudit({ actor, action: 'custom-request.create', entity: 'custom-request', entityId: doc._id, after: doc.toJSON() });
  return doc;
}

export async function updateCustomRequestStatus(id, data, actor) {
  const doc = await CustomJewelleryRequest.findById(id);
  if (!doc) throw notFound('Custom jewellery request');
  const before = { status: doc.status, quotedAmount: doc.quotedAmount };
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({ actor, action: 'custom-request.status', entity: 'custom-request', entityId: doc._id, before, after: data });
  return doc;
}
