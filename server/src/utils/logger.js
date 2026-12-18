import { env } from '../config/env.js';

/**
 * Small structured logger. Production emits one JSON object per line so log
 * shippers (Render, CloudWatch, Loki) can index fields; development prints a
 * compact human-readable line with the same fields.
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function emit(level, message, meta = {}) {
  const entry = { ts: new Date().toISOString(), level, service: 'orbit-api', msg: message, ...meta };
  const line = env.logFormat === 'json' ? JSON.stringify(entry) : `[${level}] ${message} ${Object.keys(meta).length ? JSON.stringify(meta) : ''}`.trim();
  const stream = LEVELS[level] >= LEVELS.error ? console.error : LEVELS[level] >= LEVELS.warn ? console.warn : console.log;
  stream(line);
}

export const logger = {
  debug: (message, meta) => LEVELS.debug >= LEVELS[env.logLevel || 'info'] && emit('debug', message, meta),
  info: (message, meta) => emit('info', message, meta),
  warn: (message, meta) => emit('warn', message, meta),
  error: (message, meta) => emit('error', message, meta),
};

/** Structured HTTP access log used in production instead of morgan's combined format. */
export function accessLogMiddleware(req, res, next) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    const entry = {
      ts: new Date().toISOString(),
      level: 'info',
      service: 'orbit-api',
      msg: 'http.request',
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      ip: req.ip,
      bytes: Number(res.getHeader('content-length') || 0),
    };
    (res.statusCode >= 500 ? console.error : console.log)(env.logFormat === 'json' ? JSON.stringify(entry) : `[http] ${entry.method} ${entry.path} ${entry.status} ${entry.durationMs}ms`);
  });
  next();
}
