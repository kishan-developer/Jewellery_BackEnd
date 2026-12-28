import { can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { calculatePrice } from '../../utils/pricing.js';
import { escapeRegex, paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Category } from '../categories/category.model.js';
import { Stock } from '../inventory/stock.model.js';
import { currentCaratRates, currentRates } from '../metalRates/metalRate.service.js';
import { PURITY_PERCENTAGES } from './product.constants.js';
import { Product } from './product.model.js';

const populate = [{ path: 'category', select: 'name slug' }];

const toSlug = (text) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const sortMap = {
  newest: { createdAt: -1 },
  rating: { rating: -1, reviewCount: -1 },
  'weight-asc': { netWeight: 1 },
  'weight-desc': { netWeight: -1 },
};

async function present(products, user) {
  const [rates, caratRates] = await Promise.all([currentRates(), currentCaratRates()]);
  const showCost = can(user, 'products.cost.read');
  return products.map((product) => {
    const rate = rates.find((candidate) => candidate.metal === product.metalType);
    const json = typeof product.toJSON === 'function' ? product.toJSON() : { ...product };
    delete json.__v;
    if (!showCost) delete json.purchaseCost;
    const baseRate = rate?.ratePerGram ?? (product.metalType === 'gold' ? caratRates.perGram[24] : null);
    return {
      ...json,
      price: baseRate ? calculatePrice(json, baseRate, product.metalType === 'gold' ? caratRates.perGram : null) : null,
    };
  });
}

async function normalise(data, existing) {
  const merged = { ...(existing?.toObject ? existing.toObject() : existing), ...data };
  if (data.purity && data.purityPercentage == null) {
    data.purityPercentage = PURITY_PERCENTAGES[data.purity.toUpperCase()];
    if (data.purityPercentage == null) {
      throw new ApiError(422, `purityPercentage is required for purity "${data.purity}"`);
    }
  }
  if (merged.netWeight > merged.grossWeight) throw new ApiError(422, 'netWeight cannot exceed grossWeight');
  if (Array.isArray(data.metalComponents)) {
    for (const comp of data.metalComponents) {
      const cGross = Number(comp.grossWeight ?? 0);
      const cNet = Number(comp.netWeight ?? 0);
      if (cGross > 0 && cNet > cGross) {
        throw new ApiError(422, `Component "${comp.name}": netWeight cannot exceed grossWeight`);
      }
    }
  }
  if (Array.isArray(data.variants)) {
    for (const v of data.variants) {
      const vGross = Number(v.grossWeightGrams ?? 0);
      const vNet = Number(v.netWeightGrams ?? 0);
      if (vGross > 0 && vNet > vGross) {
        throw new ApiError(422, `Variant "${v.title}": netWeightGrams cannot exceed grossWeightGrams`);
      }
    }
  }
  if (merged.makingCharge.type === 'percentage' && merged.makingCharge.value > 100) {
    throw new ApiError(422, 'A percentage making charge cannot exceed 100');
  }
  if (data.category && !(await Category.exists({ _id: data.category }))) throw new ApiError(422, 'Unknown category');
  if (!existing && !data.slug && data.name) {
    data.slug = `${toSlug(data.name)}-${String(data.sku ?? '').toLowerCase()}`.replace(/-+$/, '');
  }
  return data;
}

async function findProduct(filter, user, { lean = false } = {}) {
  let query = Product.findOne({
    ...filter,
    deletedAt: null,
    ...(!can(user, 'products.update') && { isActive: true }),
  }).populate(populate);
  if (lean) query = query.lean();
  const product = await query;
  if (!product) throw notFound('Product');
  return product;
}

export async function listProducts(
  { category, metalType, purity, collection, isBestseller, isNewArrival, q, sort, includeInactive, ...page },
  user,
) {
  const search = q && new RegExp(escapeRegex(q), 'i');
  const showInactive = includeInactive === 'true' && can(user, 'products.update');
  const result = await paginate(
    Product,
    {
      deletedAt: null,
      ...(!showInactive && { isActive: true }),
      ...(category && { category }),
      ...(metalType && { metalType }),
      ...(purity && { purity: new RegExp(`^${escapeRegex(purity)}$`, 'i') }),
      ...(collection && { collectionName: new RegExp(`^${escapeRegex(collection)}$`, 'i') }),
      ...(isBestseller === 'true' && { isBestseller: true }),
      ...(isNewArrival === 'true' && { isNewArrival: true }),
      ...(search && { $or: [{ name: search }, { sku: search }, { barcode: q }, { huid: search }, { tags: search }] }),
    },
    page,
    { populate, sort: sortMap[sort] ?? sortMap.newest, lean: true },
  );
  return { ...result, items: await present(result.items, user) };
}

export const getProduct = async (id, user) => (await present([await findProduct({ _id: id }, user, { lean: true })], user))[0];

export const getProductBySlug = async (slug, user) =>
  (await present([await findProduct({ slug: slug.toLowerCase() }, user, { lean: true })], user))[0];

export const lookupProduct = async (code, user) =>
  (
    await present(
      [await findProduct({ $or: [{ sku: code.toUpperCase() }, { barcode: code }, { huid: code.toUpperCase() }] }, user, { lean: true })],
      user,
    )
  )[0];

export async function createProduct(data, actor) {
  const product = await Product.create({ ...(await normalise(data)), barcode: data.barcode ?? data.sku });
  invalidateCache('analytics:');
  invalidateCache('categories:');
  await recordAudit({ actor, action: 'product.create', entity: 'product', entityId: product._id, after: product.toJSON() });
  return (await present([await product.populate(populate)], actor))[0];
}

export async function updateProduct(id, data, actor) {
  const product = await findProduct({ _id: id }, actor);
  const changes = await normalise(data, product);
  const before = Object.fromEntries(Object.keys(changes).map((key) => [key, product.get(key)]));
  product.set(changes);
  await product.save();
  invalidateCache('analytics:');
  invalidateCache('categories:');
  await recordAudit({ actor, action: 'product.update', entity: 'product', entityId: product._id, before, after: changes });
  return (await present([await product.populate(populate)], actor))[0];
}

export async function deleteProduct(id, actor) {
  if (await Stock.exists({ product: id, quantity: { $gt: 0 } })) {
    throw new ApiError(409, 'Product is still in stock; move the stock out first');
  }
  const product = await Product.findOneAndUpdate({ _id: id, deletedAt: null }, { deletedAt: new Date(), isActive: false });
  if (!product) throw notFound('Product');
  invalidateCache('analytics:');
  invalidateCache('categories:');
  await recordAudit({ actor, action: 'product.delete', entity: 'product', entityId: product._id });
}
