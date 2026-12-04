import crypto from 'node:crypto';
import { assertBranchAccess, branchFilter, can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Branch } from '../branches/branch.model.js';
import { DamagedItem, StockAudit, StockRequest } from './inventoryExtras.model.js';

const codeSuffix = () => crypto.randomBytes(2).toString('hex').toUpperCase();

async function resolveBranchMeta(actor, requestedBranch, requestedBranchName) {
  const effectiveBranchId = requestedBranch ?? (can(actor, 'branches.access-all') ? null : actor.branch ?? null);
  if (effectiveBranchId) assertBranchAccess(actor, effectiveBranchId);
  let branchName = requestedBranchName || '';
  if (effectiveBranchId && !branchName) {
    const branch = await Branch.findById(effectiveBranchId).select('name').lean();
    branchName = branch?.name || '';
  }
  return { branch: effectiveBranchId, branchName };
}

// ── Stock Requests ──────────────────────────────────────────────────────────
export function listStockRequests(actor, { status, branch, ...page }) {
  if (branch) assertBranchAccess(actor, branch);
  const filter = {
    ...branchFilter(actor),
    ...(status && { status }),
    ...(branch && { branch }),
  };
  return paginate(StockRequest, filter, page, { lean: true });
}

export async function createStockRequest(data, actor) {
  const { branch, branchName } = await resolveBranchMeta(actor, data.branch, data.branchName);
  const doc = await StockRequest.create({
    requestCode: `REQ-${Date.now().toString().slice(-4)}-${codeSuffix()}`,
    branch,
    branchName: branchName || 'Head Office',
    product: data.product ?? null,
    sku: data.sku ?? '',
    itemName: data.itemName,
    quantity: data.quantity,
    notes: data.notes ?? '',
    requestedBy: actor._id,
    requestedByName: actor.name || actor.email || 'Staff',
  });
  await recordAudit({ actor, action: 'inventory.request.create', entity: 'stock-request', entityId: doc._id, branch, after: doc.toJSON() });
  return doc;
}

export async function updateStockRequestStatus(id, { status, notes }, actor) {
  const doc = await StockRequest.findById(id);
  if (!doc) throw notFound('Stock request');
  if (doc.branch) assertBranchAccess(actor, doc.branch);
  const before = { status: doc.status };
  doc.status = status;
  if (notes !== undefined) doc.notes = notes;
  doc.reviewedBy = actor._id;
  await doc.save();
  await recordAudit({
    actor,
    action: 'inventory.request.status',
    entity: 'stock-request',
    entityId: doc._id,
    branch: doc.branch,
    before,
    after: { status },
  });
  return doc;
}

// ── Physical Stock Audits ───────────────────────────────────────────────────
export function listStockAudits(actor, { branch, ...page }) {
  if (branch) assertBranchAccess(actor, branch);
  const filter = { ...branchFilter(actor), ...(branch && { branch }) };
  return paginate(StockAudit, filter, page, { lean: true });
}

export async function createStockAudit(data, actor) {
  const { branch, branchName } = await resolveBranchMeta(actor, data.branch, data.branchName);
  const items = data.items.map((row) => ({
    ...row,
    variance: row.physicalQty - row.systemQty,
  }));
  const discrepancyCount = items.filter((i) => i.variance !== 0).length;
  const matchedCount = items.length - discrepancyCount;

  const doc = await StockAudit.create({
    auditCode: `AUD-${Date.now().toString().slice(-4)}-${codeSuffix()}`,
    branch,
    branchName: branchName || 'Main Vault',
    warehouse: data.warehouse ?? null,
    warehouseName: data.warehouseName ?? '',
    items,
    totalAudited: items.length,
    matchedCount,
    discrepancyCount,
    notes: data.notes ?? '',
    auditedBy: actor._id,
    auditedByName: actor.name || actor.email || 'Staff',
  });

  await recordAudit({
    actor,
    action: 'inventory.audit.create',
    entity: 'stock-audit',
    entityId: doc._id,
    branch,
    after: { auditCode: doc.auditCode, totalAudited: doc.totalAudited, discrepancyCount },
  });
  return doc;
}

// ── Damaged Jewellery ───────────────────────────────────────────────────────
export function listDamagedItems(actor, { status, branch, ...page }) {
  if (branch) assertBranchAccess(actor, branch);
  const filter = {
    ...branchFilter(actor),
    ...(status && { status }),
    ...(branch && { branch }),
  };
  return paginate(DamagedItem, filter, page, { lean: true });
}

export async function createDamagedItem(data, actor) {
  const { branch, branchName } = await resolveBranchMeta(actor, data.branch, data.branchName);
  const doc = await DamagedItem.create({
    caseCode: `DMG-${Date.now().toString().slice(-4)}-${codeSuffix()}`,
    branch,
    branchName: branchName || 'Main Vault',
    product: data.product ?? null,
    sku: data.sku ?? '',
    productName: data.productName,
    netWeightGrams: data.netWeightGrams ?? 0,
    issue: data.issue,
    disposition: data.disposition ?? 'Workshop Inspection',
    status: data.status ?? 'Reported',
    reportedBy: actor._id,
  });
  await recordAudit({ actor, action: 'inventory.damaged.create', entity: 'damaged-item', entityId: doc._id, branch, after: doc.toJSON() });
  return doc;
}

export async function updateDamagedItem(id, data, actor) {
  const doc = await DamagedItem.findById(id);
  if (!doc) throw notFound('Damaged jewellery case');
  if (doc.branch) assertBranchAccess(actor, doc.branch);
  if (Object.keys(data).length === 0) throw new ApiError(400, 'Please provide at least one field to update.');
  const before = { status: doc.status, disposition: doc.disposition };
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({
    actor,
    action: 'inventory.damaged.update',
    entity: 'damaged-item',
    entityId: doc._id,
    branch: doc.branch,
    before,
    after: data,
  });
  return doc;
}
