import { assertNonEmptyPayload, sendCreated, sendNoContent, sendSuccess } from '../../utils/apiResponse.js';
import * as banners from './banner.service.js';

export const listPublic = async (req, res) => {
  const items = await banners.listPublicBanners(req.valid.query.slot);
  return sendSuccess(res, { message: 'Active banners fetched successfully.', data: { items } });
};

export const listAll = async (req, res) => {
  const items = await banners.listAllBanners(req.valid.query.slot);
  return sendSuccess(res, { message: 'All banners fetched successfully.', data: { items } });
};

export const create = async (req, res) => {
  const data = await banners.createBanner(req.valid.body, req.user);
  return sendCreated(res, 'Banner slide created successfully.', data);
};

export const update = async (req, res) => {
  assertNonEmptyPayload(req.valid.body, 'banner');
  const data = await banners.updateBanner(req.valid.params.id, req.valid.body, req.user);
  return sendSuccess(res, { message: 'Banner slide updated successfully.', data });
};

export const reorder = async (req, res) => {
  const items = await banners.reorderBanners(req.valid.body.ids, req.user);
  return sendSuccess(res, { message: 'Banner display order updated successfully.', data: { items } });
};

export const sync = async (req, res) => {
  const items = await banners.syncBanners(req.valid.body, req.user);
  return sendSuccess(res, { message: 'Banners synced and published successfully.', data: { items } });
};

export const remove = async (req, res) => {
  await banners.deleteBanner(req.valid.params.id, req.user);
  return sendNoContent(res, 'Banner slide deleted successfully.');
};
