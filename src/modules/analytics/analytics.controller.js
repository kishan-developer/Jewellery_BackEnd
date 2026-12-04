import { sendSuccess } from '../../utils/apiResponse.js';
import * as analytics from './analytics.service.js';

export const overview = async (req, res) => {
  const data = await analytics.getOverviewAnalytics(req.user);
  return sendSuccess(res, { message: 'Dashboard overview analytics fetched successfully.', data });
};

export const customers = async (req, res) => {
  const data = await analytics.getCustomerAnalytics(req.user);
  return sendSuccess(res, { message: 'Customer analytics fetched successfully.', data });
};

export const salesReport = async (req, res) => {
  const data = await analytics.getSalesReport(req.user);
  return sendSuccess(res, { message: 'Sales and GST report fetched successfully.', data });
};
