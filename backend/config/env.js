const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'educall_crm',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  },
  jwt: {
    secret: process.env.JWT_SECRET || '',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  },
  telephony: {
    provider: process.env.TELEPHONY_PROVIDER || 'manual',
    mode: process.env.TELEPHONY_MODE || 'demo',
    apiBaseUrl: process.env.TELEPHONY_API_BASE_URL || '',
    apiKey: process.env.TELEPHONY_API_KEY || '',
    apiSecret: process.env.TELEPHONY_API_SECRET || '',
    webhookSecret: process.env.TELEPHONY_WEBHOOK_SECRET || '',
  },
  upload: {
    maxBytes: (Number(process.env.UPLOAD_MAX_MB) || 5) * 1024 * 1024,
    dir: path.resolve(__dirname, '..', 'uploads'),
  },
};

function getJwtSecret() {
  if (env.jwt.secret && env.jwt.secret.length >= 16) {
    return env.jwt.secret;
  }
  if (env.nodeEnv === 'production') {
    throw new Error('JWT_SECRET must be set to a strong secret (>=16 chars) in production.');
  }
  // Ephemeral warning only in non-production when unset
  console.warn('[SECURITY WARNING] JWT_SECRET is missing or short. Set a strong JWT_SECRET in backend/.env.');
  return 'educall-dev-only-insecure-secret-change-me';
}

module.exports = { env, getJwtSecret };
