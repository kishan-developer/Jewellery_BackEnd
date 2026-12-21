import crypto from 'node:crypto';

// Attaches X-Request-Id and Server-Timing / X-Response-Time headers for latency observability.
export function requestTiming(req, res, next) {
  const start = process.hrtime.bigint();
  const requestId = req.get('x-request-id') || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const originalWriteHead = res.writeHead.bind(res);
  res.writeHead = (...args) => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${durationMs.toFixed(2)}ms`);
      res.setHeader('Server-Timing', `api;dur=${durationMs.toFixed(2)}`);
    }
    return originalWriteHead(...args);
  };

  next();
}

// Sets Cache-Control headers on public read endpoints for fast CDN / browser caching.
// Never mark authenticated responses as publicly cacheable.
export const publicCache = (maxAgeSeconds = 30, swrSeconds = 60) => (req, res, next) => {
  if (req.get('authorization')) {
    res.setHeader('Cache-Control', 'private, no-store');
  } else {
    res.setHeader('Cache-Control', `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${swrSeconds}`);
  }
  next();
};
