import mongoose from 'mongoose';
import { cacheSize, invalidateCache, remember } from '../../utils/cache.js';
import { recordAudit } from '../audit/audit.service.js';
import { ensureAndSyncPrimaryLocation } from '../branches/branchStoreSync.js';
import { Role } from '../roles/role.model.js';
import { User } from '../users/user.model.js';
import { StoreSetting } from './setting.model.js';

const LEGACY_EMAILS = new Set(['dhammawatjewellers@gmail.com']);
const LEGACY_PHONES = new Set(['+919876543210', '919876543210', '9876543210']);
const LEGACY_LOCATION_RE = /hazratganj|mahatma gandhi marg.*226001|Hazratganj\+Lucknow|Hazratganj%2C\+Lucknow/i;
const LEGACY_CITY_RE = /^(lucknow)$/i;

function cleanLegacyField(field, value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return '';
  if (field === 'email' && LEGACY_EMAILS.has(trimmed.toLowerCase())) return '';
  if ((field === 'phone' || field === 'whatsapp') && LEGACY_PHONES.has(trimmed.replace(/[\s()-]/g, ''))) return '';
  if (field === 'city' && LEGACY_CITY_RE.test(trimmed)) return '';
  if ((field === 'address' || field === 'gmbMapUrl' || field === 'gmbEmbedUrl') && (LEGACY_LOCATION_RE.test(trimmed) || LEGACY_CITY_RE.test(trimmed))) {
    return '';
  }
  if (field === 'invoicePrefix' && trimmed === 'DJ-LKO-') return 'DJ-';
  return trimmed;
}

function normalizeWhatsappDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

async function resolveAdminContact() {
  if (mongoose.connection.readyState !== 1) return {};
  const adminRole = await Role.findOne({ name: 'admin' }).select('_id').lean();
  if (!adminRole) return {};

  const adminUser =
    (await User.findOne({ role: adminRole._id, isActive: true, deletedAt: null }).sort({ createdAt: 1 }).populate('branch').lean()) ||
    (await User.findOne({ role: adminRole._id, deletedAt: null }).sort({ createdAt: 1 }).populate('branch').lean());

  if (!adminUser) return {};

  const branchAddress = cleanLegacyField('address', adminUser.branch?.address);
  const phone = cleanLegacyField('phone', adminUser.phone) || cleanLegacyField('phone', adminUser.branch?.phone);

  return {
    email: cleanLegacyField('email', adminUser.email),
    phone,
    whatsapp: normalizeWhatsappDigits(phone),
    address: branchAddress,
  };
}

function sanitizePublicSettings(doc, adminContact = {}) {
  if (!doc) return doc;
  const keyId = (doc.razorpayKeyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const hasDbSecret = Boolean((doc.razorpayKeySecret || '').trim());
  const hasEnvSecret = Boolean((process.env.RAZORPAY_KEY_SECRET || '').trim());
  const hasSecret = hasDbSecret || hasEnvSecret;
  const { razorpayKeySecret: _secret, ...safe } = doc;

  const email = cleanLegacyField('email', safe.email) || adminContact.email || '';
  const phone = cleanLegacyField('phone', safe.phone) || adminContact.phone || '';
  const whatsapp = cleanLegacyField('whatsapp', safe.whatsapp) || normalizeWhatsappDigits(phone) || adminContact.whatsapp || '';
  const city = cleanLegacyField('city', safe.city) || '';
  const address = cleanLegacyField('address', safe.address) || adminContact.address || '';
  const gmbMapUrl = cleanLegacyField('gmbMapUrl', safe.gmbMapUrl) || '';
  const gmbEmbedUrl = cleanLegacyField('gmbEmbedUrl', safe.gmbEmbedUrl) || '';
  const invoicePrefix = cleanLegacyField('invoicePrefix', safe.invoicePrefix) || 'DJ-';

  return {
    ...safe,
    email,
    phone,
    whatsapp,
    city,
    address,
    gmbMapUrl,
    gmbEmbedUrl,
    invoicePrefix,
    razorpayKeyId: keyId,
    razorpayKeySecretSet: hasSecret,
    razorpayConfigured: Boolean(keyId && hasSecret),
  };
}

export const getSettings = () =>
  remember('settings:store', 120_000, async () => {
    const [existing, adminContact] = await Promise.all([
      StoreSetting.findOne({ key: 'store' }).lean(),
      resolveAdminContact(),
    ]);
    if (existing) return sanitizePublicSettings(existing, adminContact);
    const created = await StoreSetting.create({ key: 'store' });
    return sanitizePublicSettings(created.toJSON(), adminContact);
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

  const [updated, adminContact] = await Promise.all([
    StoreSetting.findOneAndUpdate(
      { key: 'store' },
      { $set: payload, $setOnInsert: { key: 'store' } },
      { upsert: true, returnDocument: 'after' },
    ).lean(),
    resolveAdminContact(),
  ]);
  invalidateCache('settings:');
  const safePublic = sanitizePublicSettings(updated, adminContact);
  if ('city' in payload || 'address' in payload || 'phone' in payload) {
    await ensureAndSyncPrimaryLocation(safePublic).catch(() => {});
  }
  const safeBefore = before;
  const safeAfter = { ...payload, ...(payload.razorpayKeySecret ? { razorpayKeySecret: '[REDACTED]' } : {}) };
  await recordAudit({ actor, action: 'settings.update', entity: 'storeSetting', before: safeBefore, after: safeAfter });
  return safePublic;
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
