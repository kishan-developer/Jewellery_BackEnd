import { rateLimit } from 'express-rate-limit';

const limiter = (limit, options = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      statusCode: 429,
      message: 'Too many requests. Please wait a moment and try again.',
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment and try again.',
      },
    },
    ...options,
  });

const rateLimitMax = Number(process.env.RATE_LIMIT_MAX ?? 300);
const authRateLimitMax = Number(process.env.AUTH_RATE_LIMIT_MAX ?? 10);

export const apiLimiter = limiter(rateLimitMax);
export const registerLimiter = limiter(authRateLimitMax);
export const authLimiter = limiter(authRateLimitMax, { skipSuccessfulRequests: true });
export const otpSendLimiter = limiter(Math.max(5, authRateLimitMax));
