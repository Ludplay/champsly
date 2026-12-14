import express, { type Express } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { scopePerRequest } from 'awilix-express';
import type { AwilixContainer } from 'awilix';

import { httpMetricsMiddleware, prometheusMetricsHandler } from '../observability/metrics';
import logger from '../config/logger';
import routes from './routes';
import { createHealthRouter } from './routes/health';
import errorHandler from './middlewares/error-handler.middleware';
import { globalLimiter, writeLimiter } from './middlewares/rate-limit.middleware';
import { originVerify } from './middlewares/origin-verify.middleware';
import type { Cradle } from '../config/register';

// Builds the HTTP app only: no listening socket, no Kafka, no tracing setup.
export function createApp(container: AwilixContainer<Cradle>): Express {
  const app = express();
  const healthCheck = container.resolve('healthCheck');

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        objectSrc: ["'none'"]
      }
    }
  }));

  // Ahead of /metrics, so direct hits on the instance can't read it.
  app.use(originVerify);
  // Metrics: Internal-only scrape endpoint; ahead of logging, rate limiting and CORS.
  app.get('/metrics', prometheusMetricsHandler);
  // Probes: same placement as /metrics, so they are never rate limited and create no logs or metrics.
  app.use(createHealthRouter(healthCheck));
  app.use(httpMetricsMiddleware);
  app.use(pinoHttp({ logger }));
  app.use(express.json());
  app.use(cookieParser());
  app.use(globalLimiter);
  app.use(writeLimiter);
  app.use(scopePerRequest(container));
  app.use(routes);
  app.use(errorHandler);

  return app;
}
