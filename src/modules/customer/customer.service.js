import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { MetalRate } from '../metalRates/metalRate.model.js';
import { Product } from '../products/product.model.js';
import { Address, GoldScheme, SupportTicket, Wishlist } from './customer.model.js';

const suffix = () => crypto.randomBytes(2).toString('hex').toUpperCase();

// ── Address Book (strictly owner-scoped) ────────────────────────────────────
export async function listAddresses(user) {
  const items = await Address.find({ user: user._id }).sort({ isDefault: -1, createdAt: -1 }).lean();
  return { items, total: items.length };
}

export async function createAddress(data, user) {
  if (data.isDefault) {
    await Address.updateMany({ user: user._id, isDefault: true }, { $set: { isDefault: false } });
  }
  return Address.create({
    ...data,
    user: user._id,
    recipientName: data.recipientName || user.name || '',
  });
}

export async function updateAddress(id, data, user) {
  const doc = await Address.findOne({ _id: id, user: user._id });
  if (!doc) throw notFound('Address');
  if (data.isDefault) {
    await Address.updateMany({ user: user._id, _id: { $ne: id }, isDefault: true }, { $set: { isDefault: false } });
  }
  Object.assign(doc, data);
  await doc.save();
  return doc;
}

export async function deleteAddress(id, user) {
  const doc = await Address.findOneAndDelete({ _id: id, user: user._id });
  if (!doc) throw notFound('Address');
}

// ── Wishlist (strictly owner-scoped) ────────────────────────────────────────
export async function getWishlist(user) {
  const doc = await Wishlist.findOne({ user: user._id })
    .populate({ path: 'items.product', select: 'name slug sku metal purity price images isActive' })
    .lean();
  const items = doc?.items ?? [];
  return { items, total: items.length };
}

export async function addToWishlist(productId, body, user) {
  let productDoc = null;
  if (mongoose.Types.ObjectId.isValid(productId)) {
    productDoc = await Product.findById(productId).select('_id name').lean();
  } else {
    productDoc = await Product.findOne({ $or: [{ slug: productId }, { sku: productId.toUpperCase() }] })
      .select('_id name')
      .lean();
  }

  const productKey = productDoc ? String(productDoc._id) : productId;
  const wishlist = (await Wishlist.findOne({ user: user._id })) ?? new Wishlist({ user: user._id, items: [] });

  if (!wishlist.items.some((item) => item.productKey === productKey)) {
    wishlist.items.unshift({
      product: productDoc?._id ?? null,
      productKey,
      name: productDoc?.name || body?.name || productId,
    });
    await wishlist.save();
  }
  return getWishlist(user);
}

export async function removeFromWishlist(productId, user) {
  await Wishlist.updateOne(
    { user: user._id },
    { $pull: { items: { $or: [{ productKey: productId }, ...(mongoose.Types.ObjectId.isValid(productId) ? [{ product: productId }] : [])] } } },
  );
  return getWishlist(user);
}

// ── Gold Saving Schemes ─────────────────────────────────────────────────────
async function current22kRatePer10g() {
  const latest22k = await MetalRate.findOne({ metal: 'gold', purity: '22K' }).sort({ effectiveFrom: -1, createdAt: -1 }).lean();
  if (latest22k?.ratePerGram) return Math.round(latest22k.ratePerGram * 10);
  const latest24k = await MetalRate.findOne({ metal: 'gold', purity: '24K' }).sort({ effectiveFrom: -1, createdAt: -1 }).lean();
  if (latest24k?.ratePerGram) return Math.round(latest24k.ratePerGram * (22 / 24) * 10);
  return 116050;
}

export async function listGoldSchemes(user) {
  const isStaff = can(user, 'schemes.manage');
  const filter = isStaff ? {} : { user: user._id };
  const items = await GoldScheme.find(filter).sort({ createdAt: -1 }).lean();
  return { items, total: items.length };
}

export async function createGoldScheme(data, user) {
  const now = new Date();
  const nextDue = new Date(now);
  nextDue.setMonth(nextDue.getMonth() + 1);
  const maturity = new Date(now);
  maturity.setMonth(maturity.getMonth() + data.totalInstallments);

  const scheme = await GoldScheme.create({
    enrollmentId: `GSS-${Date.now().toString().slice(-4)}-${suffix()}`,
    user: user._id,
    customerName: user.name || user.email || 'Customer',
    planName: data.planName,
    monthlyAmount: data.monthlyAmount,
    totalInstallments: data.totalInstallments,
    bonusAmount: data.monthlyAmount,
    nextDueDate: nextDue,
    maturityDate: maturity,
  });

  await recordAudit({ actor: user, action: 'gold-scheme.enroll', entity: 'gold-scheme', entityId: scheme._id, after: scheme.toJSON() });
  return scheme;
}

export async function payGoldSchemeInstallment(id, body, user) {
  const isStaff = can(user, 'schemes.manage');
  const scheme = await GoldScheme.findOne(isStaff ? { _id: id } : { _id: id, user: user._id });
  if (!scheme) throw notFound('Gold saving scheme');
  if (scheme.status !== 'Active') {
    throw new ApiError(409, `Scheme ${scheme.enrollmentId} is ${scheme.status} and cannot accept more installments.`);
  }
  if (scheme.paidInstallments >= scheme.totalInstallments) {
    throw new ApiError(409, `All ${scheme.totalInstallments} installments have already been paid.`);
  }

  const amount = body.amount ?? scheme.monthlyAmount;
  const rate22kPer10g = await current22kRatePer10g();
  const gramsCredited = Number(((amount / rate22kPer10g) * 10).toFixed(3));
  const now = new Date();
  const monthLabel =
    body.monthLabel ||
    new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(now);

  scheme.installments.push({
    monthLabel,
    paidAt: now,
    amount,
    rate22kPer10g,
    gramsCredited,
    status: 'Paid',
  });
  scheme.paidInstallments += 1;
  scheme.accumulatedGrams22k = Number((scheme.accumulatedGrams22k + gramsCredited).toFixed(3));

  const nextDue = new Date(scheme.nextDueDate);
  nextDue.setMonth(nextDue.getMonth() + 1);
  scheme.nextDueDate = nextDue;

  if (scheme.paidInstallments >= scheme.totalInstallments) {
    scheme.status = 'Matured';
  }
  await scheme.save();

  await recordAudit({
    actor: user,
    action: 'gold-scheme.installment',
    entity: 'gold-scheme',
    entityId: scheme._id,
    after: { amount, rate22kPer10g, gramsCredited, paidInstallments: scheme.paidInstallments },
  });
  return scheme;
}

// ── Support & Complaints Tickets ────────────────────────────────────────────
export function listSupportTickets(user, { status, ...page }) {
  const isStaff = can(user, 'support.manage');
  const filter = {
    ...(isStaff ? {} : { user: user._id }),
    ...(status && { status }),
  };
  return paginate(SupportTicket, filter, page, { lean: true });
}

export async function createSupportTicket(data, user) {
  const doc = await SupportTicket.create({
    ticketCode: `TKT-${Date.now().toString().slice(-4)}-${suffix()}`,
    user: user._id,
    customerName: user.name || user.email || 'Customer',
    ...data,
  });
  await recordAudit({ actor: user, action: 'support-ticket.create', entity: 'support-ticket', entityId: doc._id, after: doc.toJSON() });
  return doc;
}

export async function updateSupportTicket(id, data, user) {
  const isStaff = can(user, 'support.manage');
  const doc = await SupportTicket.findOne(isStaff ? { _id: id } : { _id: id, user: user._id });
  if (!doc) throw notFound('Support ticket');
  if (!isStaff && data.status && data.status !== 'Closed') {
    throw new ApiError(403, 'Only support staff can change ticket status to this state.');
  }
  const before = { status: doc.status };
  Object.assign(doc, data);
  await doc.save();
  await recordAudit({ actor: user, action: 'support-ticket.update', entity: 'support-ticket', entityId: doc._id, before, after: data });
  return doc;
}
