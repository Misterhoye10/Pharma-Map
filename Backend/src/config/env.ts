import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV ?? 'development';

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (nodeEnv === 'production') {
    throw new Error('JWT_SECRET environment variable (min 16 chars) is required in production');
  }
  // Ephemeral random secret for local/test runs when JWT_SECRET is omitted; never hardcoded.
  return crypto.randomBytes(32).toString('hex');
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv,
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  staleInventoryHours: Number(process.env.STALE_INVENTORY_HOURS ?? 48),
  expiryAlertDays: Number(process.env.EXPIRY_ALERT_DAYS ?? 90),
  smsProvider: process.env.SMS_PROVIDER ?? 'demo',
};
