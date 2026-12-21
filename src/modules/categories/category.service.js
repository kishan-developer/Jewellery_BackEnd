import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache, remember } from '../../utils/cache.js';
import { Product } from '../products/product.model.js';
import { Category } from './category.model.js';

function normalizeCategoryPayload(data) {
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

export const listCategories = (includeInactive) =>
  remember(`categories:list:${includeInactive ? 'all' : 'active'}`, 60_000, async () => {
    const [categories, counts] = await Promise.all([
      Category.find(includeInactive ? {} : { isActive: true }).sort({ name: 1 }).lean(),
      Product.aggregate([
        { $match: { deletedAt: null } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), Number(c.count) || 0]));
    return categories.map((cat) => {
      const images =
        Array.isArray(cat.images) && cat.images.length > 0
          ? cat.images
          : cat.image
            ? [cat.image]
            : [];
      return {
        ...cat,
        image: cat.image || images[0] || '',
        images,
        productCount: countMap.get(String(cat._id)) ?? 0,
      };
    });
  });

export async function createCategory(data) {
  const category = await Category.create(normalizeCategoryPayload(data));
  invalidateCache('categories:');
  return category;
}

export async function updateCategory(id, data) {
  const category = await Category.findByIdAndUpdate(id, normalizeCategoryPayload(data), {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!category) throw notFound('Category');
  invalidateCache('categories:');
  return category;
}

export async function deleteCategory(id) {
  if (await Product.exists({ category: id })) throw new ApiError(409, 'Category still has products; deactivate it instead');
  const { deletedCount } = await Category.deleteOne({ _id: id });
  if (!deletedCount) throw notFound('Category');
  invalidateCache('categories:');
}
