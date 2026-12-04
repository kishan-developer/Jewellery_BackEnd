import { z } from 'zod';

export const schemaOptions = { timestamps: true, toJSON: { versionKey: false } };

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');
export const idParams = z.object({ id: objectId });
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export async function paginate(
  model,
  filter,
  { page = 1, limit = 20 },
  { sort = { createdAt: -1 }, populate = [], select, lean = false } = {},
) {
  let query = model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
  if (select) query = query.select(select);
  if (populate.length) query = query.populate(populate);
  if (lean) query = query.lean();

  const [items, total] = await Promise.all([query, model.countDocuments(filter)]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) || 1 };
}

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
