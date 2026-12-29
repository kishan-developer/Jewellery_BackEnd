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

export const getHomePage = async (req, res) => {
  const data = await settings.getSettings();
  return sendSuccess(res, {
    message: 'Homepage sections fetched successfully.',
    data: { homePage: data?.homePage ?? null },
  });
};

export const updateHomePage = async (req, res) => {
  const homePage = req.body?.config ?? req.body?.homePage ?? req.body;
  const data = await settings.updateSettings({ homePage }, req.user);
  return sendSuccess(res, {
    message: 'Homepage sections saved successfully.',
    data: { homePage: data?.homePage ?? null },
  });
};

export const getNavigation = async (req, res) => {
  const data = await settings.getSettings();
  return sendSuccess(res, {
    message: 'Website navigation fetched successfully.',
    data: { items: Array.isArray(data?.navigationMenu) ? data.navigationMenu : null },
  });
};

export const updateNavigation = async (req, res) => {
  const items = req.valid.body.items;
  const data = await settings.updateSettings({ navigationMenu: items }, req.user);
  return sendSuccess(res, {
    message: 'Website navigation saved and published successfully.',
    data: { items: Array.isArray(data?.navigationMenu) ? data.navigationMenu : items },
  });
};

export const clearCache = async (req, res) => {
  const data = await settings.clearAllCache(req.user);
  return sendSuccess(res, {
    message: 'Backend application cache cleared successfully.',
    data,
  });
};
