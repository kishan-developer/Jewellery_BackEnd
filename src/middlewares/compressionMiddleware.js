import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';

const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);
const MIN_COMPRESS_BYTES = 1024;

// Zero-dependency response compression (Brotli / Gzip) for JSON payloads >= 1 KB.
export function compressJson(req, res, next) {
  if (process.env.NODE_ENV === 'test') return next();
  const acceptEncoding = req.get('accept-encoding') ?? '';
  const encoding = acceptEncoding.includes('br') ? 'br' : acceptEncoding.includes('gzip') ? 'gzip' : null;
  if (!encoding) return next();

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    const json = JSON.stringify(body);
    if (!json || json.length < MIN_COMPRESS_BYTES) {
      return originalJson(body);
    }

    const buffer = Buffer.from(json, 'utf8');
    const compress =
      encoding === 'br'
        ? brotliAsync(buffer, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } })
        : gzipAsync(buffer, { level: 6 });

    compress
      .then((compressed) => {
        if (res.headersSent) return;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', compressed.length);
        res.send(compressed);
      })
      .catch(() => {
        if (!res.headersSent) originalJson(body);
      });
    return res;
  };

  next();
}
