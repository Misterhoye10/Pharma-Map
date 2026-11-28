import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { appointmentsRouter } from './modules/appointments/appointments.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { discoveryRouter } from './modules/discovery/discovery.routes.js';
import { facilitiesRouter } from './modules/facilities/facilities.routes.js';
import { inventoryRouter } from './modules/inventory/inventory.routes.js';
import { medicinesRouter } from './modules/medicines/medicines.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { procurementRouter } from './modules/procurement/procurement.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(
    '/api/v1',
    rateLimit({
      windowMs: 60_000,
      max: 240,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'pharma-map-backend',
      apiBase: '/api/v1',
      health: '/health',
    });
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'pharma-map-backend', timestamp: new Date().toISOString() });
  });

  app.get('/api/v1', (_req, res) => {
    res.json({
      data: {
        service: 'pharma-map-backend',
        status: 'ok',
        endpoints: [
          '/auth/login',
          '/medicines',
          '/inventory/alerts',
          '/procurement/recommendations',
          '/discovery/facilities',
          '/appointment-slots',
          '/analytics/system-strain',
        ],
      },
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/facilities', facilitiesRouter);
  app.use('/api/v1/medicines', medicinesRouter);
  app.use('/api/v1/inventory', inventoryRouter);
  app.use('/api/v1/procurement', procurementRouter);
  app.use('/api/v1/discovery', discoveryRouter);
  app.use('/api/v1', appointmentsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/analytics', analyticsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
