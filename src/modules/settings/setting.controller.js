import { assertNonEmptyPayload, sendSuccess } from '../../utils/apiResponse.js';
import * as settings from './setting.service.js';

export const get = async (req, res) => {
  const data = await settings.getSettings();
  return sendSuccess(res, { message: 'Store settings fetched successfully.', data });
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'store settings');
  const data = await settings.updateSettings(req.valid.body, req.user);
  return sendSuccess(res, { message: 'Store settings updated successfully.', data });
};
