import { ApiError } from './ApiError.js';

function toPlain(value) {
  if (!value) return value;
  if (typeof value.toJSON === 'function') return value.toJSON();
  return value;
}

/**
 * Standardized, user-friendly API success envelope.
 * Preserves top-level keys of plain objects for backwards compatibility while
 * always exposing `{ success, statusCode, message, data }`.
 */
export function sendSuccess(res, { status = 200, message = 'Request completed successfully', data = null } = {}) {
  const plain = toPlain(data);
  if (plain && typeof plain === 'object' && !Array.isArray(plain)) {
    const clean = { ...plain };
    delete clean.__v;
    return res.status(status).json({
      ...clean,
      success: true,
      statusCode: status,
      message,
      data: clean,
    });
  }

  return res.status(status).json({
    success: true,
    statusCode: status,
    message,
    data: plain,
  });
}

export const sendCreated = (res, message, data) => sendSuccess(res, { status: 201, message, data });

export function sendNoContent(res, message = 'Completed successfully') {
  res.setHeader('X-Api-Message', message);
  return res.status(204).end();
}

/**
 * Defensive check ensuring PATCH/update requests contain at least one editable field.
 */
export function assertNonEmptyPayload(body, entityName = 'record') {
  if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
    throw new ApiError(400, `Please provide at least one field to update this ${entityName}.`);
  }
}
