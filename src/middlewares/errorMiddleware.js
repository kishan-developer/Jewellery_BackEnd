import { ApiError } from '../utils/ApiError.js';

const STATUS_CODES = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
};

const DUPLICATE_FIELD_MESSAGES = {
  email: 'An account with this email address already exists.',
  sku: 'This SKU code is already assigned to another product.',
  barcode: 'This barcode is already registered to another product.',
  slug: 'This URL slug is already in use. Please choose another.',
  code: 'This code is already in use. Please enter a unique code.',
  name: 'A record with this name already exists.',
  invoiceNumber: 'Invoice number conflict occurred. Please retry.',
};

export const notFoundHandler = (req) => {
  throw new ApiError(404, `The requested endpoint ${req.method} ${req.originalUrl} was not found.`);
};

export function errorHandler(error, req, res, next) {
  let { status, message, details } = error;
  let code = STATUS_CODES[status] ?? 'INTERNAL_ERROR';

  if (error.name === 'ValidationError') {
    status = 422;
    code = 'VALIDATION_ERROR';
    details = Object.values(error.errors).map((issue) => ({
      field: issue.path,
      path: issue.path,
      message: issue.message,
    }));
    message = details[0]?.message ? `Please check your input: ${details[0].message}` : 'Please check the highlighted fields.';
  } else if (error.name === 'CastError') {
    status = 400;
    code = 'INVALID_ID';
    message = `Invalid ${error.path || 'identifier'} provided. Please check and try again.`;
  } else if (error.code === 11000) {
    status = 409;
    code = 'DUPLICATE_RESOURCE';
    const fields = Object.keys(error.keyPattern ?? {});
    const primaryField = fields[0];
    message =
      DUPLICATE_FIELD_MESSAGES[primaryField] ??
      `${fields.join(', ') || 'This record'} already exists. Please use a different value.`;
    details = primaryField ? [{ field: primaryField, path: primaryField, message }] : undefined;
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    code = 'MALFORMED_JSON';
    message = 'The request contains invalid JSON. Please check your payload formatting.';
  } else if (!(error instanceof ApiError)) {
    status = error.status >= 400 && error.status < 500 ? error.status : 500;
    code = STATUS_CODES[status] ?? 'INTERNAL_ERROR';
    if (status === 500) {
      console.error(error);
      message = 'Something went wrong on our side. Please try again in a moment.';
    }
  } else {
    code = STATUS_CODES[status] ?? 'API_ERROR';
  }

  res.status(status).json({
    success: false,
    statusCode: status,
    message,
    requestId: req.requestId,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}
