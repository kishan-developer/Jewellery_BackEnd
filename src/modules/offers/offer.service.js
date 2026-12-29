import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache, remember } from '../../utils/cache.js';
import { round2 } from '../../utils/pricing.js';
import { recordAudit } from '../audit/audit.service.js';
import { Product } from '../products/product.model.js';
import { Offer } from './offer.model.js';

const populateFields = [
  { path: 'productIds', select: 'name sku slug images netWeight metalType purity sellingPrice' },
  { path: 'categoryIds', select: 'name slug' },
];

export const listPublicOffers = () =>
  remember('offers:public', 30_000, async () => {
    const now = new Date();
    return Offer.find({
      isActive: true,
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      ],
    })
      .populate(populateFields)
      .sort({ createdAt: -1 })
      .lean();
  });

export const listAllOffers = () =>
  Offer.find({})
    .populate(populateFields)
    .sort({ createdAt: -1 })
    .lean();

export async function createOffer(data, actor) {
  const cleanCode = data.code ? data.code.trim().toUpperCase() : null;
  if (cleanCode && (await Offer.exists({ code: cleanCode }))) {
    throw new ApiError(409, `Coupon code "${cleanCode}" already exists.`);
  }
  const created = await Offer.create({
    ...data,
    code: cleanCode,
    startDate: data.startDate ? new Date(data.startDate) : null,
    endDate: data.endDate ? new Date(data.endDate) : null,
  });
  invalidateCache('offers:');
  await recordAudit({ actor, action: 'offer.create', entity: 'offer', entityId: created._id, after: data });
  return Offer.findById(created._id).populate(populateFields).lean();
}

export async function updateOffer(id, data, actor) {
  const existing = await Offer.findById(id);
  if (!existing) throw notFound('Offer');

  const next = { ...data };
  if (next.code !== undefined) {
    const cleanCode = next.code ? next.code.trim().toUpperCase() : null;
    if (cleanCode && (await Offer.exists({ code: cleanCode, _id: { $ne: existing._id } }))) {
      throw new ApiError(409, `Coupon code "${cleanCode}" already exists.`);
    }
    next.code = cleanCode;
  }
  if (next.startDate !== undefined) next.startDate = next.startDate ? new Date(next.startDate) : null;
  if (next.endDate !== undefined) next.endDate = next.endDate ? new Date(next.endDate) : null;

  Object.assign(existing, next);
  await existing.save();
  invalidateCache('offers:');
  await recordAudit({ actor, action: 'offer.update', entity: 'offer', entityId: existing._id, after: next });
  return Offer.findById(existing._id).populate(populateFields).lean();
}

export async function deleteOffer(id, actor) {
  const deleted = await Offer.findByIdAndDelete(id);
  if (!deleted) throw notFound('Offer');
  invalidateCache('offers:');
  await recordAudit({ actor, action: 'offer.delete', entity: 'offer', entityId: deleted._id });
}

export async function validateAndCalculateOffer({ code, items = [] }) {
  const cleanCode = String(code ?? '').trim().toUpperCase();
  if (!cleanCode) throw new ApiError(422, 'Please enter a coupon code.');

  const offer = await Offer.findOne({ code: cleanCode, isActive: true }).lean();
  if (!offer) throw new ApiError(404, `Invalid or inactive coupon code "${cleanCode}".`);

  const now = new Date();
  if (offer.startDate && now < new Date(offer.startDate)) {
    throw new ApiError(422, `Coupon "${cleanCode}" is not active yet.`);
  }
  if (offer.endDate && now > new Date(offer.endDate)) {
    throw new ApiError(422, `Coupon "${cleanCode}" has expired.`);
  }
  if (offer.usageLimit != null && (offer.usedCount ?? 0) >= offer.usageLimit) {
    throw new ApiError(422, `Coupon "${cleanCode}" has reached its maximum usage limit.`);
  }

  // Normalize item product IDs & category IDs from DB when available
  const objectIds = items.map((i) => i.productId).filter((id) => /^[0-9a-f]{24}$/i.test(id));
  const slugKeys = items.map((i) => i.productId).filter((id) => !/^[0-9a-f]{24}$/i.test(id));
  const dbProducts = await Product.find({
    deletedAt: null,
    $or: [
      ...(objectIds.length ? [{ _id: { $in: objectIds } }] : []),
      ...(slugKeys.length ? [{ slug: { $in: slugKeys } }] : []),
    ],
  })
    .select('_id slug category')
    .lean();

  const byKey = new Map();
  for (const p of dbProducts) {
    byKey.set(String(p._id), p);
    byKey.set(String(p.slug), p);
  }

  const allowedProductSet = new Set((offer.productIds ?? []).map((id) => String(id)));
  const allowedCategorySet = new Set((offer.categoryIds ?? []).map((id) => String(id)));

  let totalCartSubtotal = 0;
  let eligibleSubtotal = 0;

  for (const item of items) {
    const lineAmount = round2(Number(item.unitPrice ?? 0) * Number(item.quantity ?? 1));
    totalCartSubtotal = round2(totalCartSubtotal + lineAmount);

    if (offer.scope === 'all') {
      eligibleSubtotal = round2(eligibleSubtotal + lineAmount);
    } else {
      const dbMatch = byKey.get(String(item.productId));
      const resolvedProdId = dbMatch ? String(dbMatch._id) : String(item.productId);
      const resolvedCatId = dbMatch ? String(dbMatch.category ?? '') : String(item.categoryId ?? '');
      if (allowedProductSet.has(resolvedProdId) || (resolvedCatId && allowedCategorySet.has(resolvedCatId))) {
        eligibleSubtotal = round2(eligibleSubtotal + lineAmount);
      }
    }
  }

  if (offer.scope === 'selected' && eligibleSubtotal <= 0) {
    throw new ApiError(
      422,
      `Coupon "${cleanCode}" is only valid on selected jewellery items not currently in your bag.`,
    );
  }

  const baseForMinCheck = offer.scope === 'selected' ? eligibleSubtotal : totalCartSubtotal;
  if ((offer.minOrderValue ?? 0) > 0 && baseForMinCheck < offer.minOrderValue) {
    throw new ApiError(
      422,
      `Minimum eligible spend of ₹${offer.minOrderValue.toLocaleString('en-IN')} is required for "${cleanCode}".`,
    );
  }

  let discountAmount =
    offer.discountType === 'percentage'
      ? round2((eligibleSubtotal * offer.discountValue) / 100)
      : round2(offer.discountValue);

  if (offer.maxDiscountAmount != null && offer.maxDiscountAmount > 0) {
    discountAmount = Math.min(discountAmount, offer.maxDiscountAmount);
  }
  discountAmount = round2(Math.min(discountAmount, eligibleSubtotal));

  return {
    offer,
    code: offer.code,
    title: offer.title,
    scope: offer.scope,
    discountType: offer.discountType,
    discountValue: offer.discountValue,
    eligibleSubtotal,
    discountAmount,
  };
}
