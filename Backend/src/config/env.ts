import dotenv from 'dotenv';

dotenv.config();

const jwtSecret = process.env.JWT_SECRET ?? 'dev-only-secret-change-in-production-32chars';

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  staleInventoryHours: Number(process.env.STALE_INVENTORY_HOURS ?? 48),
  expiryAlertDays: Number(process.env.EXPIRY_ALERT_DAYS ?? 90),
  smsProvider: process.env.SMS_PROVIDER ?? 'demo',
};
