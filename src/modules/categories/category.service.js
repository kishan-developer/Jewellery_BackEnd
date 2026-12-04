import { ApiError, notFound } from '../../utils/ApiError.js';
import { invalidateCache, remember } from '../../utils/cache.js';
import { Product } from '../products/product.model.js';
import { Category } from './category.model.js';

export const listCategories = (includeInactive) =>
  remember(`categories:list:${includeInactive ? 'all' : 'active'}`, 60_000, () =>
    Category.find(includeInactive ? {} : { isActive: true }).sort({ name: 1 }).lean(),
  );

export async function createCategory(data) {
  const category = await Category.create(data);
  invalidateCache('categories:');
  return category;
}

export async function updateCategory(id, data) {
  const category = await Category.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true });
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
