import { sendCreated, sendSuccess } from '../../utils/apiResponse.js';
import * as metalRates from './metalRate.service.js';

const publicRate = ({ metal, carat, ratePerGram, effectiveFrom }) => ({
  metal,
  ...(carat != null && { carat }),
  ratePerGram,
  effectiveFrom,
});

export const current = async (req, res) => {
  const items = (await metalRates.currentRates()).map(publicRate);
  return sendSuccess(res, { message: 'Current metal rates fetched successfully.', data: { items } });
};

export const caratRates = async (req, res) => {
  const data = await metalRates.currentCaratRates();
  return sendSuccess(res, { message: 'Carat-wise gold rates fetched successfully.', data });
};

export const setCaratRates = async (req, res) => {
  const data = await metalRates.setCaratRates(req.valid.body, req.user);
  return sendCreated(
    res,
    `Gold 24K, 18K & 14K rates updated and ${data.affectedProducts} product price(s) recalculated automatically.`,
    data,
  );
};

export const previewRepricing = async (req, res) => {
  const data = await metalRates.previewRepricing(req.valid.query);
  return sendSuccess(res, { message: 'Product repricing preview calculated successfully.', data });
};

export const history = async (req, res) => {
  const data = await metalRates.rateHistory(req.valid.query);
  return sendSuccess(res, { message: 'Metal rate history fetched successfully.', data });
};

export const set = async (req, res) => {
  const data = await metalRates.setRate(req.valid.body, req.user);
  return sendCreated(res, 'Metal rate published successfully.', data);
};
