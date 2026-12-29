import { notFound } from '../../utils/ApiError.js';
import { invalidateCache, remember } from '../../utils/cache.js';
import { recordAudit } from '../audit/audit.service.js';
import { Banner } from './banner.model.js';

export const listPublicBanners = (slot = 'hero') =>
  remember(`banners:public:${slot}`, 60_000, () =>
    Banner.find({ slot, isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
  );

export const listAllBanners = (slot) =>
  Banner.find(slot ? { slot } : {}).sort({ slot: 1, sortOrder: 1, createdAt: 1 }).lean();

export async function createBanner(data, actor) {
  const count = await Banner.countDocuments({ slot: data.slot ?? 'hero' });
  const banner = await Banner.create({ ...data, sortOrder: data.sortOrder ?? count });
  invalidateCache('banners:');
  await recordAudit({ actor, action: 'banner.create', entity: 'banner', entityId: banner._id, after: banner.toJSON() });
  return banner;
}

export async function updateBanner(id, data, actor) {
  const banner = await Banner.findByIdAndUpdate(id, data, { returnDocument: 'after' });
  if (!banner) throw notFound('Banner');
  invalidateCache('banners:');
  await recordAudit({ actor, action: 'banner.update', entity: 'banner', entityId: banner._id, after: data });
  return banner;
}

export async function reorderBanners(ids, actor) {
  const ops = ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: index } } } }));
  await Banner.bulkWrite(ops);
  invalidateCache('banners:');
  await recordAudit({ actor, action: 'banner.reorder', entity: 'banner', after: { ids } });
  return Banner.find({ _id: { $in: ids } }).sort({ sortOrder: 1 }).lean();
}

export async function syncBanners({ slot = 'hero', slides = [] }, actor) {
  const docs = slides.map((slide, index) => ({
    slot: slide.slot ?? slot,
    eyebrow: slide.eyebrow ?? '',
    title: slide.title || `Banner ${index + 1}`,
    text: slide.text ?? '',
    cta: slide.cta || 'Shop now',
    href: slide.href || '/products',
    ...(slide.image ? { image: slide.image } : {}),
    background: slide.background || 'from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]',
    sortOrder: index,
    isActive: typeof slide.active === 'boolean' ? slide.active : (slide.isActive ?? true),
  }));

  await Banner.deleteMany({ slot });
  const created = docs.length ? await Banner.insertMany(docs) : [];
  invalidateCache('banners:');
  await recordAudit({
    actor,
    action: 'banner.sync',
    entity: 'banner',
    after: { slot, count: created.length },
  });
  return Banner.find({ slot }).sort({ sortOrder: 1, createdAt: 1 }).lean();
}

export async function deleteBanner(id, actor) {
  const banner = await Banner.findByIdAndDelete(id);
  if (!banner) throw notFound('Banner');
  invalidateCache('banners:');
  await recordAudit({ actor, action: 'banner.delete', entity: 'banner', entityId: banner._id });
}
