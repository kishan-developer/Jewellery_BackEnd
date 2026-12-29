import { can } from '../../middlewares/permissionMiddleware.js';
import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache } from '../../utils/cache.js';
import { calculatePrice } from '../../utils/pricing.js';
import { escapeRegex, paginate } from '../../utils/schema.js';
import { recordAudit } from '../audit/audit.service.js';
import { Category } from '../categories/category.model.js';
import { Stock } from '../inventory/stock.model.js';
import { stockIn } from '../inventory/inventory.service.js';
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
  const matchingCategories = search
    ? await Category.find({ isActive: true, $or: [{ name: search }, { slug: search }] })
        .select('_id')
        .lean()
    : [];
  const matchingCatIds = matchingCategories.map((c) => c._id);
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
      ...(search && {
        $or: [
          { name: search },
          { sku: search },
          { barcode: q },
          { huid: search },
          { tags: search },
          { metalType: search },
          { metalLabel: search },
          { purity: search },
          { collectionName: search },
          { occasion: search },
          { productType: search },
          ...(matchingCatIds.length > 0 ? [{ category: { $in: matchingCatIds } }] : []),
        ],
      }),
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

export async function bulkLookupProducts(codes, user) {
  const rawCodes = Array.from(new Set(codes.map((c) => String(c ?? '').trim()).filter(Boolean)));
  const upperCodes = Array.from(new Set(rawCodes.map((c) => c.toUpperCase())));
  if (!rawCodes.length) return { items: [], foundCount: 0 };

  const found = await Product.find({
    deletedAt: null,
    ...(!can(user, 'products.update') && { isActive: true }),
    $or: [{ sku: { $in: upperCodes } }, { barcode: { $in: rawCodes } }, { huid: { $in: upperCodes } }],
  })
    .populate(populate)
    .lean();

  if (!found.length) return { items: [], foundCount: 0 };

  const stockRows = await Stock.aggregate([
    { $match: { product: { $in: found.map((p) => p._id) } } },
    { $group: { _id: '$product', total: { $sum: '$quantity' } } },
  ]);
  const stockByProduct = new Map(stockRows.map((row) => [String(row._id), Number(row.total ?? 0)]));
  const presented = await present(found, user);
  const items = presented.map((item) => ({
    ...item,
    stockQty: stockByProduct.get(String(item._id)) ?? 0,
  }));

  return { items, foundCount: items.length };
}

export async function bulkCreateProducts({ items, onDuplicateSku = 'skip', warehouseId }, actor) {
  const results = [];
  const savedPairs = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const canStockIn = Boolean(warehouseId) && can(actor, 'inventory.stock-in');
  const canUpdate = can(actor, 'products.update');

  for (let index = 0; index < items.length; index += 1) {
    const rawItem = items[index];
    const { stockQty, ...productFields } = rawItem;
    const sku = String(productFields.sku ?? '').trim().toUpperCase();
    const barcode = String(productFields.barcode ?? sku).trim();
    const name = String(productFields.name ?? '').trim();

    try {
      const existing = await Product.findOne({
        deletedAt: null,
        $or: [{ sku }, { barcode }],
      });

      if (existing) {
        if (onDuplicateSku === 'skip') {
          skippedCount += 1;
          results.push({
            index,
            sku,
            name,
            status: 'skipped',
            id: String(existing._id),
            message: `SKU "${sku}" already exists — skipped.`,
          });
          continue;
        }
        if (onDuplicateSku === 'error') {
          failedCount += 1;
          results.push({
            index,
            sku,
            name,
            status: 'failed',
            message: `SKU "${sku}" already exists.`,
          });
          continue;
        }
        if (!canUpdate) {
          failedCount += 1;
          results.push({
            index,
            sku,
            name,
            status: 'failed',
            message: 'You do not have permission to update existing products.',
          });
          continue;
        }

        const changes = await normalise({ ...productFields, sku, barcode }, existing);
        const before = Object.fromEntries(Object.keys(changes).map((key) => [key, existing.get(key)]));
        existing.set(changes);
        await existing.save();
        await recordAudit({
          actor,
          action: 'product.update',
          entity: 'product',
          entityId: existing._id,
          before,
          after: { ...changes, source: 'bulk-csv' },
        });
        updatedCount += 1;
        savedPairs.push({ resultIndex: results.length, doc: existing, stockQty: Number(stockQty ?? 0) });
        results.push({
          index,
          sku,
          name,
          status: 'updated',
          id: String(existing._id),
          message: 'Updated existing product',
        });
        continue;
      }

      const qtyNum = Number(stockQty ?? 0);
      const trackingType = productFields.trackingType ?? (qtyNum === 1 ? 'piece' : 'quantity');
      const normalised = await normalise({ ...productFields, trackingType, sku, barcode });
      const created = await Product.create({ ...normalised, barcode });
      await recordAudit({
        actor,
        action: 'product.create',
        entity: 'product',
        entityId: created._id,
        after: { ...created.toJSON(), source: 'bulk-csv' },
      });

      let stockWarning;
      if (canStockIn && qtyNum > 0) {
        try {
          await stockIn(
            {
              product: String(created._id),
              warehouse: warehouseId,
              quantity: qtyNum,
              reason: 'Initial vault stock from Bulk CSV import',
            },
            actor,
          );
        } catch (stockErr) {
          stockWarning = stockErr instanceof Error ? stockErr.message : 'Stock sync failed';
        }
      }

      createdCount += 1;
      savedPairs.push({ resultIndex: results.length, doc: created, stockQty: qtyNum });
      results.push({
        index,
        sku,
        name,
        status: 'created',
        id: String(created._id),
        message: stockWarning ? `Product created (stock warning: ${stockWarning})` : 'Product created',
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        index,
        sku,
        name,
        status: 'failed',
        message: err instanceof Error ? err.message : 'Failed to import row',
      });
    }
  }

  if (createdCount > 0 || updatedCount > 0) {
    invalidateCache('analytics:');
    invalidateCache('categories:');
  }

  if (savedPairs.length > 0) {
    const populatedDocs = await Product.find({ _id: { $in: savedPairs.map((pair) => pair.doc._id) } })
      .populate(populate)
      .lean();
    const presentedList = await present(populatedDocs, actor);
    const byId = new Map(presentedList.map((item) => [String(item._id), item]));
    for (const pair of savedPairs) {
      const presented = byId.get(String(pair.doc._id));
      if (presented) {
        results[pair.resultIndex].product = { ...presented, stockQty: pair.stockQty };
      }
    }
  }

  return {
    total: items.length,
    createdCount,
    updatedCount,
    skippedCount,
    failedCount,
    results,
  };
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
