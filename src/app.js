import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { compressJson } from './middlewares/compressionMiddleware.js';
import { errorHandler, notFoundHandler } from './middlewares/errorMiddleware.js';
import { requestTiming } from './middlewares/performanceMiddleware.js';
import { apiLimiter } from './middlewares/rateLimitMiddleware.js';
import { apiRoutes } from './routes/index.js';
import { UPLOADS_DIR } from './modules/uploads/upload.service.js';

const corsOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const app = express();

app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));
app.disable('x-powered-by');
app.set('etag', 'strong');
app.use(requestTiming);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: corsOrigins.length > 0 ? corsOrigins : true, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(compressJson);
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d', immutable: false }));

const healthPayload = () => ({
  status: 'ok',
  message: 'Welcome to the Jwelley API',
  db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  uptimeSeconds: Math.round(process.uptime()),
  timestamp: new Date().toISOString(),
});

app.get('/', (req, res) => res.json(healthPayload()));
app.get('/health', (req, res) => res.json(healthPayload()));
app.use('/api/v1', apiLimiter, apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);
