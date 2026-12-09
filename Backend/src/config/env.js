const path = require('node:path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const httpUrl = z
  .string()
  .trim()
  .refine((value) => /^https?:\/\/.+/i.test(value), 'must be an http(s) URL');

const DEV_ACCESS_SECRET = 'dev-access-secret-change-me';
const DEV_REFRESH_SECRET = 'dev-refresh-secret-change-me';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:4200'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    DATABASE_URL: optionalString,
    PGHOST: z.string().trim().min(1).default('localhost'),
    PGPORT: z.coerce.number().int().min(1).max(65535).default(5432),
    PGUSER: z.string().trim().min(1).default('shophub'),
    PGPASSWORD: z.string().default('shophub_password'),
    PGDATABASE: z.string().trim().min(1).default('shophub'),

    JWT_ACCESS_SECRET: z.string().min(16).default(DEV_ACCESS_SECRET),
    JWT_REFRESH_SECRET: z.string().min(16).default(DEV_REFRESH_SECRET),
    JWT_ACCESS_TTL: z.string().trim().min(1).default('15m'),
    JWT_REFRESH_TTL: z.string().trim().min(1).default('7d'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),

    S3_ENDPOINT: httpUrl.default('http://localhost:9000'),
    S3_PUBLIC_ENDPOINT: httpUrl.default('http://localhost:9000'),
    S3_ACCESS_KEY: z.string().trim().min(1).default('shophub'),
    S3_SECRET_KEY: z.string().min(1).default('shophub_minio_password'),
    S3_BUCKET: z.string().trim().min(1).default('shop-hub'),
    S3_REGION: z.string().trim().min(1).default('us-east-1'),
    S3_UPLOAD_TTL_SECONDS: z.coerce.number().int().positive().default(600),
    S3_READ_TTL_SECONDS: z.coerce.number().int().positive().default(900),

    MAIL_DRIVER: z.enum(['console', 'smtp']).default('console'),
    MAIL_FROM: z.string().trim().min(1).default('ShopHub <no-reply@shophub.local>'),
    SMTP_HOST: optionalString,
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    QUEUE_DRIVER: z.enum(['memory']).default('memory'),
    PAYMENT_DRIVER: z.enum(['stub', 'razorpay']).default('stub'),
    PAYMENT_HOLD_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    RAZORPAY_KEY_ID: optionalString,
    RAZORPAY_KEY_SECRET: optionalString,
    RAZORPAY_WEBHOOK_SECRET: optionalString,

    SEED_PASSWORD: z.string().min(8).default('Password123!'),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_DRIVER === 'razorpay') {
      if (!env.RAZORPAY_KEY_ID) {
        ctx.addIssue({
          code: 'custom',
          path: ['RAZORPAY_KEY_ID'],
          message: 'RAZORPAY_KEY_ID is required when PAYMENT_DRIVER=razorpay',
        });
      }
      if (!env.RAZORPAY_KEY_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['RAZORPAY_KEY_SECRET'],
          message: 'RAZORPAY_KEY_SECRET is required when PAYMENT_DRIVER=razorpay',
        });
      }
      if (!env.RAZORPAY_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['RAZORPAY_WEBHOOK_SECRET'],
          message: 'RAZORPAY_WEBHOOK_SECRET is required when PAYMENT_DRIVER=razorpay',
        });
      }
    }

    if (env.MAIL_DRIVER === 'smtp' && !env.SMTP_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_HOST'],
        message: 'SMTP_HOST is required when MAIL_DRIVER=smtp',
      });
    }

    if (env.NODE_ENV !== 'production') {
      return;
    }

    if (!env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is required in production',
      });
    }

    if (env.JWT_ACCESS_SECRET === DEV_ACCESS_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET must be changed in production',
      });
    }

    if (env.JWT_REFRESH_SECRET === DEV_REFRESH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be changed in production',
      });
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${details}`);
}

const env = parsed.data;

const corsOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const config = {
  env: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  corsOrigins,
  logLevel: env.LOG_LEVEL,
  seedPassword: env.SEED_PASSWORD,
  db: {
    url: env.DATABASE_URL,
    host: env.PGHOST,
    port: env.PGPORT,
    user: env.PGUSER,
    password: env.PGPASSWORD,
    database: env.PGDATABASE,
  },
  auth: {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTtl: env.JWT_ACCESS_TTL,
    refreshTtl: env.JWT_REFRESH_TTL,
    bcryptRounds: env.BCRYPT_ROUNDS,
    refreshCookieName: 'shophub_refresh',
    refreshCookiePath: '/api/v1/auth',
    issuer: 'shophub',
    audience: 'shophub-api',
  },
  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
  },
  storage: {
    endpoint: env.S3_ENDPOINT,
    publicEndpoint: env.S3_PUBLIC_ENDPOINT,
    accessKey: env.S3_ACCESS_KEY,
    secretKey: env.S3_SECRET_KEY,
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    uploadTtlSeconds: env.S3_UPLOAD_TTL_SECONDS,
    readTtlSeconds: env.S3_READ_TTL_SECONDS,
  },
  mail: {
    driver: env.MAIL_DRIVER,
    from: env.MAIL_FROM,
    smtp: {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
    },
  },
  queue: {
    driver: env.QUEUE_DRIVER,
  },
  payments: {
    driver: env.PAYMENT_DRIVER,
    holdMinutes: env.PAYMENT_HOLD_MINUTES,
    razorpay: {
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    },
  },
};

module.exports = config;
