import { sendSuccess } from '../../utils/apiResponse.js';
import * as notifications from './notification.service.js';

export const list = async (req, res) => {
  const data = await notifications.listNotifications(req.valid.query, req.user);
  return sendSuccess(res, { message: 'Notifications fetched successfully.', data });
};

export const setRead = async (req, res) => {
  const data = await notifications.setNotificationRead(req.valid.params.id, req.valid.body.unread, req.user);
  return sendSuccess(res, {
    message: data.unread ? 'Notification marked as unread.' : 'Notification marked as read.',
    data,
  });
};

export const readAll = async (req, res) => {
  const data = await notifications.markAllRead(req.user);
  return sendSuccess(res, { message: 'All notifications marked as read.', data });
};
