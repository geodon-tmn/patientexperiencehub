import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import router from './routes';
import { logger } from './lib/logger';
import { errorHandler, HttpError } from './lib/http';
import { csrfGuard, loadSession } from './middlewares/auth';

const app: Express = express();

// Replit (and most hosts) terminate TLS at a proxy; trust one hop so req.ip
// and secure cookies work correctly.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split('?')[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(
  helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-origin' },
  }),
);

// The website and API share one origin in production, so CORS is off by
// default. Set ALLOWED_ORIGINS (comma-separated) only if another origin needs access.
const allowed = (process.env['ALLOWED_ORIGINS'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
if (allowed.length) app.use(cors({ origin: allowed, credentials: true }));

app.use(cookieParser());
app.use(express.json({ limit: '200kb' }));
app.use(csrfGuard);
app.use(loadSession);

app.use('/api', router);
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found', 'not_found')));
app.use(errorHandler);

export default app;
