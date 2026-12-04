import crypto from 'node:crypto';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { escapeRegex, paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { PurchaseOrder, Supplier } from './procurement.model.js';

const suffix = () => crypto.randomBytes(2).toString('hex').toUpperCase();

// ── Suppliers ───────────────────────────────────────────────────────────────
export function listSuppliers({ q, activeOnly, ...page }) {
  const rx = q && new RegExp(escapeRegex(q), 'i');
  const filter = {
    ...(activeOnly ? { isActive: true } : {}),
    ...(rx && { $or: [{ name: rx }, { city: rx }, { specialty: rx }] }),
  };
  return paginate(Supplier, filter, page, { lean: true });
}

export async function createSupplier(data, actor) {
  const doc = await Supplier.create({
    ...data,
    code: `SUP-${Date.now().toString().slice(-4)}-${suffix()}`,
  });
  await recordAudit({ actor, action: 'supplier.create', entity: 'supplier', entityId: doc._id, after: doc.toJSON() });
  return doc;
}

export async function updateSupplier(id, data, actor) {
  const doc = await Supplier.findById(id);
  if (!doc) throw notFound('Supplier');
  const before = doc.toJSON();
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({ actor, action: 'supplier.update', entity: 'supplier', entityId: doc._id, before, after: data });
  return doc;
}

export async function deleteSupplier(id, actor) {
  const doc = await Supplier.findById(id);
  if (!doc) throw notFound('Supplier');
  if (await PurchaseOrder.exists({ supplier: id, status: { $in: ['Requested', 'Approved', 'In Transit'] } })) {
    throw new ApiError(409, 'Cannot delete a supplier that still has active purchase orders.');
  }
  await doc.deleteOne();
  await recordAudit({ actor, action: 'supplier.delete', entity: 'supplier', entityId: doc._id, before: doc.toJSON() });
}

// ── Purchase Orders & Requests ──────────────────────────────────────────────
export function listPurchases({ kind, status, supplier, ...page }) {
  const filter = {
    ...(kind && { kind }),
    ...(status && { status }),
    ...(supplier && { supplier }),
  };
  return paginate(PurchaseOrder, filter, page, { lean: true });
}

export async function createPurchase(data, actor) {
  let supplierDoc = null;
  if (data.supplier) {
    supplierDoc = await Supplier.findById(data.supplier);
    if (!supplierDoc) throw notFound('Supplier');
  }
  const supplierName = data.supplierName || supplierDoc?.name;
  if (!supplierName) throw new ApiError(422, 'Please provide a supplier or supplierName.');

  const initialStatus = data.status ?? (data.kind === 'request' ? 'Requested' : 'Approved');
  const po = await PurchaseOrder.create({
    poNumber: `PO-${Date.now().toString().slice(-4)}-${suffix()}`,
    kind: data.kind,
    supplier: supplierDoc?._id ?? null,
    supplierName,
    branch: data.branch ?? actor.branch ?? null,
    itemsDescription: data.itemsDescription,
    weightGrams: data.weightGrams ?? 0,
    amount: data.amount,
    status: initialStatus,
    notes: data.notes ?? '',
    createdBy: actor._id,
    receivedAt: initialStatus === 'Received' ? new Date() : null,
  });

  if (supplierDoc && initialStatus !== 'Received') {
    await Supplier.updateOne({ _id: supplierDoc._id }, { $inc: { activeOrders: 1, balance: data.amount } });
  }
  invalidateCache('analytics:');
  await recordAudit({ actor, action: 'purchase.create', entity: 'purchase', entityId: po._id, after: po.toJSON() });
  return po;
}

export async function updatePurchaseStatus(id, { status, notes }, actor) {
  const po = await PurchaseOrder.findById(id);
  if (!po) throw notFound('Purchase order');
  const prevStatus = po.status;
  if (prevStatus === 'Cancelled' || prevStatus === 'Received') {
    throw new ApiError(409, `Purchase order ${po.poNumber} is already ${prevStatus} and cannot be modified.`);
  }

  po.status = status;
  if (notes !== undefined) po.notes = notes;
  if (status === 'Received') po.receivedAt = new Date();
  await po.save();

  if (po.supplier && (status === 'Received' || status === 'Cancelled')) {
    const decBalance = status === 'Cancelled' ? -po.amount : 0;
    await Supplier.updateOne(
      { _id: po.supplier },
      { $inc: { activeOrders: -1, balance: decBalance } },
    );
  }

  invalidateCache('analytics:');
  await recordAudit({
    actor,
    action: 'purchase.status',
    entity: 'purchase',
    entityId: po._id,
    before: { status: prevStatus },
    after: { status },
  });
  return po;
}
