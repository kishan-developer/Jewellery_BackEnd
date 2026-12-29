import mongoose from 'mongoose';
import { cacheSize, invalidateCache, remember } from '../../utils/cache.js';
import { recordAudit } from '../audit/audit.service.js';
import { StoreSetting } from './setting.model.js';

function sanitizePublicSettings(doc) {
  if (!doc) return doc;
  const keyId = (doc.razorpayKeyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const hasDbSecret = Boolean((doc.razorpayKeySecret || '').trim());
  const hasEnvSecret = Boolean((process.env.RAZORPAY_KEY_SECRET || '').trim());
  const hasSecret = hasDbSecret || hasEnvSecret;
  const { razorpayKeySecret: _secret, ...safe } = doc;
  return {
    ...safe,
    razorpayKeyId: keyId,
    razorpayKeySecretSet: hasSecret,
    razorpayConfigured: Boolean(keyId && hasSecret),
  };
}

export const getSettings = () =>
  remember('settings:store', 120_000, async () => {
    const existing = await StoreSetting.findOne({ key: 'store' }).lean();
    if (existing) return sanitizePublicSettings(existing);
    const created = await StoreSetting.create({ key: 'store' });
    return sanitizePublicSettings(created.toJSON());
  });

export async function getRawStoreSettings() {
  if (mongoose.connection.readyState !== 1) return null;
  const existing = await StoreSetting.findOne({ key: 'store' }).lean();
  if (existing) return existing;
  const created = await StoreSetting.create({ key: 'store' });
  return created.toJSON();
}

export async function updateSettings(data, actor) {
  const before = await getSettings();
  const payload = { ...data };
  if (typeof payload.razorpayKeySecret === 'string' && !payload.razorpayKeySecret.trim()) {
    delete payload.razorpayKeySecret;
  }

  const updated = await StoreSetting.findOneAndUpdate(
    { key: 'store' },
    { $set: payload, $setOnInsert: { key: 'store' } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  invalidateCache('settings:');
  const safeBefore = before;
  const safeAfter = { ...payload, ...(payload.razorpayKeySecret ? { razorpayKeySecret: '[REDACTED]' } : {}) };
  await recordAudit({ actor, action: 'settings.update', entity: 'storeSetting', before: safeBefore, after: safeAfter });
  return sanitizePublicSettings(updated);
}

export async function clearAllCache(actor) {
  const clearedKeys = cacheSize();
  invalidateCache();
  const clearedAt = new Date().toISOString();
  await recordAudit({
    actor,
    action: 'cache.clear',
    entity: 'cache',
    after: { clearedKeys, clearedAt },
  });
  return { clearedKeys, clearedAt };
}
