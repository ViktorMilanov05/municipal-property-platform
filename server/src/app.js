import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { allow, browserPolicy, limit } from './middleware/security.js';
import { catalogErrorHandler } from './middleware/catalogErrors.js';
import { HttpError } from './services/catalogValidation.js';
import { createSessions } from './services/sessions.js';
import { createMailer } from './services/mail.js';
import { authRouter } from './routes/auth.js';
import { usersRouter } from './routes/users.js';
import { createCategoryRouter } from './routes/categories.js';
import { createPropertyRouter } from './routes/properties.js';
import { watchlistRouter } from './routes/watchlist.js';
import { applicationsRouter } from './routes/applications.js';
import { auctionsRouter } from './routes/auctions.js';
import { statsRouter } from './routes/stats.js';
import { contractsRouter } from './routes/contracts.js';

const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));

export function createApp(config) {
  const app = express();
  const secure = config.CLIENT_ORIGIN.startsWith('https:');
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use(helmet({
    strictTransportSecurity: secure,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: { directives: {
      'script-src': ["'self'"], 'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'],
      'font-src': ["'self'"], 'frame-ancestors': ["'none'"],
      'upgrade-insecure-requests': secure ? [] : null
    } }
  }));
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.set('X-Request-Id', req.id);
    next();
  });
  app.get('/healthz', limit(30), (req, res) => res.json({ ok: true }));
  app.get('/readyz', limit(30), async (req, res) => {
    try {
      if (mongoose.connection.readyState !== 1) return res.status(503).json({ ok: false });
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 1500 });
      res.json({ ok: true });
    } catch { res.status(503).json({ ok: false }); }
  });

  const sessions = createSessions(config);
  const requireStaff = allow(sessions.authenticate, 'staff', 'admin');
  app.locals.sendMail = createMailer(config);
  app.use('/api', limit(180), browserPolicy(config.CLIENT_ORIGIN),
    cors({ origin: config.CLIENT_ORIGIN, credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'] }),
    cookieParser(), express.json({ limit: '32kb', inflate: false }));
  app.use('/api/auth', authRouter(sessions, app.locals.sendMail, config.CLIENT_ORIGIN));
  app.use('/api/users', usersRouter(sessions));
  app.use('/api/categories', createCategoryRouter(requireStaff));
  app.use('/api/properties', createPropertyRouter(requireStaff, config.UPLOAD_DIR));
  app.use('/api/watchlist', watchlistRouter(sessions));
  app.use('/api/applications', applicationsRouter(sessions, config.UPLOAD_DIR));
  app.use('/api/auctions', auctionsRouter(sessions));
  app.use('/api/stats', statsRouter(sessions));
  app.use('/api/contracts', contractsRouter(sessions));
  const missing = () => { throw new HttpError(404, 'Route not found.', 'NOT_FOUND'); };
  app.use(['/api', '/healthz', '/readyz'], missing);
  app.use(express.static(dist, { index: false }));
  app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }));
  app.use(missing);
  app.use(catalogErrorHandler);
  return app;
}
