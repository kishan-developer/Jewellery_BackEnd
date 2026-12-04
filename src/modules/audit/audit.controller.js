import { sendSuccess } from '../../utils/apiResponse.js';
import { listAuditLogs } from './audit.service.js';

export const list = async (req, res) => {
  const data = await listAuditLogs(req.valid.query);
  return sendSuccess(res, { message: 'Audit logs fetched successfully.', data });
};
