const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const pino = require('pino');
const pinoHttp = require('pino-http');
const config = require('./src/config/env');
const { ping } = require('./src/config/db');
const apiRouter = require('./src/routes');
const requestId = require('./src/middleware/requestId');
const apiRateLimiter = require('./src/middleware/rateLimit');
const ApiError = require('./src/utils/ApiError');
const { notFound, errorHandler } = require('./src/middleware/errorHandler');

const logger = pino({ level: config.logLevel });

const app = express();

if (config.isProduction) {
  app.set('trust proxy', 1);
}

app.use(requestId);
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
    autoLogging: !config.isTest,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie'],
      censor: '[REDACTED]',
    },
  }),
);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(ApiError.forbidden(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  }),
);
app.post(
  '/api/v1/payments/webhook',
  express.raw({ type: 'application/json', limit: '1mb' }),
  (req, res, next) => {
    req.rawBody = req.body;
    next();
  },
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

app.get('/health', (req, res) => {
  res.json({
    success: true,
    data: { status: 'ok', env: config.env, uptime: process.uptime() },
  });
});

app.get('/health/ready', async (req, res) => {
  try {
    await ping();
    res.json({ success: true, data: { status: 'ready', database: 'up' } });
  } catch (error) {
    res.status(503).json({
      success: false,
      error: { message: 'Service not ready', details: { database: 'down' } },
    });
  }
});

app.use('/api', apiRateLimiter);
app.use('/api/v1', apiRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
