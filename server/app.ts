import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import './db.ts';
import { getCloudSyncStatus, startCloudRealtimeSync } from './cloudSync.ts';
import { authRouter } from './routes/authRoutes.ts';
import { resourcesRouter } from './routes/resourcesRoutes.ts';
import { umsRouter } from './routes/umsRoutes.ts';

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  startCloudRealtimeSync();

  // Basic security headers & strict JSON body size limit
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Mount API routes
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'pub-central-library-api',
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
      cloudSync: getCloudSyncStatus(),
    });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/resources', resourcesRouter);
  app.use('/api/ums', umsRouter);

  // Return clean 404 JSON for unknown /api paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

export function attachApiErrorHandler(app: Express): void {
  // Global error handler — never leaks stack traces or SQL internals to clients
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server-error]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
  });
}
