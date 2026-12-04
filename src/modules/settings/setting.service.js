import { invalidateCache, remember } from '../../utils/cache.js';
import { recordAudit } from '../audit/audit.service.js';
import { StoreSetting } from './setting.model.js';

export const getSettings = () =>
  remember('settings:store', 120_000, async () => {
    const existing = await StoreSetting.findOne({ key: 'store' }).lean();
    if (existing) return existing;
    const created = await StoreSetting.create({ key: 'store' });
    return created.toJSON();
  });

export async function updateSettings(data, actor) {
  const before = await getSettings();
  const updated = await StoreSetting.findOneAndUpdate(
    { key: 'store' },
    { $set: data, $setOnInsert: { key: 'store' } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  invalidateCache('settings:');
  await recordAudit({ actor, action: 'settings.update', entity: 'storeSetting', before, after: data });
  return updated;
}
