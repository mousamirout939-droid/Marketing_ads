import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import authRoutes from './routes/authRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import leadRoutes from './routes/leadRoutes.js';
import audienceRoutes from './routes/audienceRoutes.js';
import budgetRoutes from './routes/budgetRoutes.js';
import insightRoutes from './routes/insightRoutes.js';
import { teamRouter, notificationRouter, settingsRouter } from './routes/accountRoutes.js';
import forecastRoutes from './routes/forecastRoutes.js';
import integrationRoutes from './routes/integrationRoutes.js';
import { outboxRouter, activityRouter } from './routes/outboxRoutes.js';
import { accessLogMiddleware } from './utils/logger.js';
import { platformRouter } from './routes/platformRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // Preview panels embed the app in a cross-origin iframe. Helmet's default
      // X-Frame-Options: SAMEORIGIN made browsers refuse to render it (blank panel).
      frameguard: false,
    })
  );

  const allowedOrigins = env.clientOrigin.split(',').map((origin) => origin.trim()).filter(Boolean);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  // Structured JSON access logs in production (LOG_FORMAT=json); concise dev logs otherwise.
  if (env.nodeEnv !== 'test') {
    if (env.logFormat === 'json') app.use(accessLogMiddleware);
    else app.use(morgan('dev'));
  }

  // Basic CSRF hardening for cookie-authenticated writes: cross-site forms cannot set custom headers.
  app.use('/api', (req, res, next) => {
    if (env.isProd && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-orbit-client') !== 'web') {
      return res.status(403).json({ success: false, message: 'Missing client request header' });
    }
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1200,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.nodeEnv === 'test',
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      status: 'ok',
      service: 'orbit-api',
      environment: env.nodeEnv,
      time: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      memory: process.memoryUsage(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/campaigns', campaignRoutes);
  app.use('/api/leads', leadRoutes);
  app.use('/api/audiences', audienceRoutes);
  app.use('/api/budgets', budgetRoutes);
  app.use('/api/team', teamRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/forecast', forecastRoutes);
  app.use('/api/integrations', integrationRoutes);
  app.use('/api/outbox', outboxRouter);
  app.use('/api/activity', activityRouter);
  app.use('/api/platform', platformRouter);
  app.use('/api', insightRoutes);

  app.use('/api', notFoundHandler);

  // Diagnostic: some hosting proxies cut large responses short. If that ever
  // happens, log it instead of silently shipping a truncated bundle.
  app.use((req, res, next) => {
    res.on('close', () => {
      const declared = Number(res.getHeader('content-length') || 0);
      if (declared && !res.writableFinished) {
        console.warn(
          `[response] closed early: ${req.method} ${req.originalUrl} sent ${declared} bytes but the peer disconnected first`
        );
      }
    });
    next();
  });

  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { maxAge: env.isProd ? '1h' : 0, index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.set('Cache-Control', 'no-store');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) =>
      res.status(200).json({
        success: true,
        message: 'Orbit API is running. The React client is not built yet — run npm run build or start the Vite dev server.',
        docs: '/api/health',
      })
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
