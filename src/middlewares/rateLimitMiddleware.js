import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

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

export const apiLimiter = limiter(env.rateLimitMax);
export const registerLimiter = limiter(env.authRateLimitMax);
export const authLimiter = limiter(env.authRateLimitMax, { skipSuccessfulRequests: true });
export const otpSendLimiter = limiter(Math.max(5, env.authRateLimitMax));
