import { ApiError } from '../utils/ApiError.js';

const formatFieldName = (pathParts) =>
  pathParts.length > 0 ? pathParts.join('.') : 'input';

export const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: formatFieldName(issue.path),
        path: [part, ...issue.path].join('.'),
        message: issue.message,
      }));
      const first = details[0];
      const summary = first
        ? `Invalid ${first.field}: ${first.message}`
        : 'Please check the submitted fields and try again.';
      throw new ApiError(422, summary, details);
    }
    req.valid[part] = result.data;
  }
  next();
};
