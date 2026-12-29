import { Types } from 'mongoose';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { escapeRegex, paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Notification } from '../notifications/notification.model.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { Review } from './review.model.js';

const adminPopulate = [
  { path: 'product', select: 'name sku slug images' },
  { path: 'repliedBy', select: 'name email' },
];

async function resolveProductByKey(productKey) {
  const key = String(productKey ?? '').trim();
  const filter = Types.ObjectId.isValid(key) ? { _id: key } : { slug: key.toLowerCase() };
  const product = await Product.findOne({ ...filter, deletedAt: null }).select('_id name sku slug rating reviewCount').lean();
  if (!product) throw notFound('Product');
  return product;
}

async function computeSummaryForProduct(productId) {
  const rows = await Review.aggregate([
    { $match: { product: new Types.ObjectId(String(productId)), status: 'Approved' } },
    { $group: { _id: '$rating', count: { $sum: 1 } } },
  ]);

  const countByStar = new Map(rows.map((r) => [Number(r._id), Number(r.count)]));
  let totalCount = 0;
  let totalStars = 0;
  for (let s = 1; s <= 5; s += 1) {
    const c = countByStar.get(s) ?? 0;
    totalCount += c;
    totalStars += s * c;
  }

  const averageRating = totalCount > 0 ? Math.round((totalStars / totalCount) * 10) / 10 : 0;
  const breakdown = [5, 4, 3, 2, 1].map((stars) => {
    const count = countByStar.get(stars) ?? 0;
    const percent = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
    return { stars, count, percent };
  });

  return { averageRating, reviewCount: totalCount, breakdown };
}

async function recalculateProductRating(productId) {
  const summary = await computeSummaryForProduct(productId);
  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        rating: summary.reviewCount > 0 ? summary.averageRating : 5,
        reviewCount: summary.reviewCount,
      },
    },
  );
  return summary;
}

function presentPublicReview(raw) {
  const obj = typeof raw.toJSON === 'function' ? raw.toJSON() : { ...raw };
  return {
    _id: String(obj._id),
    product: String(obj.product),
    reviewerName: obj.reviewerName,
    rating: Number(obj.rating),
    title: obj.title ?? '',
    comment: obj.comment,
    verifiedPurchase: Boolean(obj.verifiedPurchase),
    status: obj.status,
    adminReply: obj.adminReply ?? '',
    adminRepliedAt: obj.adminRepliedAt ?? null,
    createdAt: obj.createdAt,
  };
}

export async function listProductReviews(productKey, page = {}) {
  const product = await resolveProductByKey(productKey);
  const [result, summary] = await Promise.all([
    paginate(
      Review,
      { product: product._id, status: 'Approved' },
      page,
      { sort: { createdAt: -1 }, lean: true },
    ),
    computeSummaryForProduct(product._id),
  ]);

  return {
    ...result,
    items: result.items.map(presentPublicReview),
    summary,
  };
}

export async function createProductReview(productKey, data, user) {
  const product = await resolveProductByKey(productKey);
  const reviewerName = (data.reviewerName?.trim() || user?.name?.trim() || '').trim();
  if (reviewerName.length < 2) {
    throw new ApiError(422, 'Please provide your name (at least 2 characters)');
  }

  const reviewerEmail = (data.reviewerEmail?.trim() || user?.email?.trim() || '').toLowerCase() || undefined;
  const verifiedPurchase = user?._id
    ? Boolean(
        await Order.exists({
          customer: user._id,
          'lines.product': product._id,
          status: { $ne: 'Cancelled' },
        }),
      )
    : false;

  const created = await Review.create({
    product: product._id,
    user: user?._id ?? null,
    reviewerName,
    reviewerEmail,
    rating: data.rating,
    title: data.title?.trim() ?? '',
    comment: data.comment.trim(),
    verifiedPurchase,
    status: 'Approved',
  });

  const summary = await recalculateProductRating(product._id);

  await Notification.create({
    title: `New ${data.rating}★ Customer Review`,
    detail: `${reviewerName} reviewed ${product.name} (${product.sku})`,
    category: 'System',
  }).catch(() => {});

  if (user?._id) {
    await recordAudit({
      actor: user,
      action: 'review.create',
      entity: 'review',
      entityId: created._id,
      after: { product: product._id, rating: data.rating, title: data.title ?? '' },
    });
  }

  return {
    review: presentPublicReview(created),
    summary,
  };
}

export async function listAdminReviews({ product, status, rating, q, ...page }) {
  const search = q && new RegExp(escapeRegex(q), 'i');
  let matchingProductIds = [];
  if (search) {
    const matchedProducts = await Product.find({
      deletedAt: null,
      $or: [{ name: search }, { sku: search }],
    })
      .select('_id')
      .lean();
    matchingProductIds = matchedProducts.map((p) => p._id);
  }

  const filter = {
    ...(product && { product }),
    ...(status && { status }),
    ...(rating && { rating }),
    ...(search && {
      $or: [
        { reviewerName: search },
        { reviewerEmail: search },
        { title: search },
        { comment: search },
        ...(matchingProductIds.length > 0 ? [{ product: { $in: matchingProductIds } }] : []),
      ],
    }),
  };

  const [result, agg] = await Promise.all([
    paginate(Review, filter, page, { sort: { createdAt: -1 }, populate: adminPopulate, lean: true }),
    Review.aggregate([
      ...(product ? [{ $match: { product: new Types.ObjectId(String(product)) } }] : []),
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ['$status', 'Approved'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
          hidden: { $sum: { $cond: [{ $eq: ['$status', 'Hidden'] }, 1, 0] } },
          avgRating: { $avg: '$rating' },
        },
      },
    ]),
  ]);

  const rawStats = agg[0] ?? { total: 0, approved: 0, pending: 0, hidden: 0, avgRating: 0 };
  return {
    ...result,
    stats: {
      total: Number(rawStats.total ?? 0),
      approved: Number(rawStats.approved ?? 0),
      pending: Number(rawStats.pending ?? 0),
      hidden: Number(rawStats.hidden ?? 0),
      avgRating: rawStats.avgRating ? Math.round(Number(rawStats.avgRating) * 10) / 10 : 0,
    },
  };
}

export async function updateAdminReview(id, changes, actor) {
  const review = await Review.findById(id);
  if (!review) throw notFound('Review');

  const before = { status: review.status, adminReply: review.adminReply };
  if (changes.status !== undefined) review.status = changes.status;
  if (changes.adminReply !== undefined) {
    const trimmed = changes.adminReply.trim();
    review.adminReply = trimmed;
    review.adminRepliedAt = trimmed ? new Date() : null;
    review.repliedBy = trimmed ? actor._id : null;
  }

  await review.save();
  await recalculateProductRating(review.product);
  await recordAudit({
    actor,
    action: 'review.update',
    entity: 'review',
    entityId: review._id,
    before,
    after: { status: review.status, adminReply: review.adminReply },
  });

  return Review.findById(review._id).populate(adminPopulate).lean();
}

export async function deleteAdminReview(id, actor) {
  const review = await Review.findByIdAndDelete(id);
  if (!review) throw notFound('Review');
  await recalculateProductRating(review.product);
  await recordAudit({
    actor,
    action: 'review.delete',
    entity: 'review',
    entityId: review._id,
    before: { product: review.product, rating: review.rating, reviewerName: review.reviewerName },
  });
}
