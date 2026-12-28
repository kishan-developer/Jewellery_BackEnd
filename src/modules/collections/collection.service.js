import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache, remember } from '../../utils/cache.js';
import { Product } from '../products/product.model.js';
import { Collection } from './collection.model.js';

function normalizeCollectionPayload(data) {
  const next = { ...data };
  if (Array.isArray(next.images)) {
    const cleaned = [...new Set(next.images.map((s) => String(s).trim()).filter(Boolean))];
    next.images = cleaned;
    next.image = next.image?.trim() || cleaned[0] || '';
  } else if (typeof next.image === 'string') {
    const trimmed = next.image.trim();
    next.image = trimmed;
    if (trimmed) next.images = [trimmed];
  }
  return next;
}

export const listCollections = (includeInactive) =>
  remember(`collections:list:${includeInactive ? 'all' : 'active'}`, 60_000, async () => {
    const [collections, counts] = await Promise.all([
      Collection.find(includeInactive ? {} : { isActive: true }).sort({ name: 1 }).lean(),
      Product.aggregate([
        { $match: { deletedAt: null, collectionName: { $nin: [null, ''] } } },
        { $group: { _id: { $toLower: '$collectionName' }, count: { $sum: 1 } } },
      ]),
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), Number(c.count) || 0]));
    return collections.map((col) => {
      const images =
        Array.isArray(col.images) && col.images.length > 0
          ? col.images
          : col.image
            ? [col.image]
            : [];
      const countByName = countMap.get(String(col.name || '').toLowerCase()) ?? 0;
      const countBySlug = countMap.get(String(col.slug || '').toLowerCase()) ?? 0;
      return {
        ...col,
        image: col.image || images[0] || '',
        images,
        productCount: Math.max(countByName, countBySlug),
      };
    });
  });

export async function createCollection(data) {
  const collection = await Collection.create(normalizeCollectionPayload(data));
  invalidateCache('collections:');
  return collection;
}

export async function updateCollection(id, data) {
  const collection = await Collection.findByIdAndUpdate(id, normalizeCollectionPayload(data), {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!collection) throw notFound('Collection');
  invalidateCache('collections:');
  return collection;
}

export async function deleteCollection(id) {
  const existing = await Collection.findById(id).lean();
  if (!existing) throw notFound('Collection');
  if (await Product.exists({ collectionName: existing.name, deletedAt: null })) {
    throw new ApiError(409, 'Collection still has products; hide it instead');
  }
  await Collection.deleteOne({ _id: id });
  invalidateCache('collections:');
}
