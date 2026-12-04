import { can } from '../../middlewares/permissionMiddleware.js';
import { notFound } from '../../utils/ApiError.js';
import { paginate } from '../../utils/schema.js';
import { Notification } from './notification.model.js';

const notificationScope = (user) =>
  can(user, 'branches.access-all') ? {} : { $or: [{ branch: null }, { branch: user.branch ?? null }] };

export const createNotification = (data, session) =>
  Notification.create([data], session ? { session } : undefined).then(([doc]) => doc);

export async function listNotifications({ unreadOnly, category, ...page }, user) {
  const scope = notificationScope(user);
  const filter = {
    ...scope,
    ...(unreadOnly === 'true' && { unread: true }),
    ...(category && { category }),
  };
  const [result, unreadCount] = await Promise.all([
    paginate(Notification, filter, page, { lean: true }),
    Notification.countDocuments({ ...scope, unread: true }),
  ]);
  return { ...result, unreadCount };
}

export async function setNotificationRead(id, unread, user) {
  const doc = await Notification.findOneAndUpdate(
    { _id: id, ...notificationScope(user) },
    { unread },
    { returnDocument: 'after' },
  ).lean();
  if (!doc) throw notFound('Notification');
  return doc;
}

export async function markAllRead(user) {
  const { modifiedCount } = await Notification.updateMany(
    { ...notificationScope(user), unread: true },
    { $set: { unread: false } },
  );
  return { markedRead: modifiedCount };
}
