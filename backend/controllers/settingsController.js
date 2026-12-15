const { query, pingDatabase } = require('../config/db');
const { sendSuccess, asyncHandler } = require('../utils/response');
const { isGeminiConfigured } = require('../services/geminiService');
const { getTelephonyStatus } = require('../services/telephonyService');
const { env } = require('../config/env');

const getSystemSettings = asyncHandler(async (_req, res) => {
  let dbConnected = false;
  try {
    dbConnected = await pingDatabase();
  } catch {
    dbConnected = false;
  }

  const providers = await query('SELECT id, provider_key, display_name, is_active, mode, webhook_secret_configured FROM telephony_providers ORDER BY id ASC').catch(() => []);

  return sendSuccess(res, {
    environment: env.nodeEnv,
    database: {
      connected: dbConnected,
      name: env.db.database,
      host: env.db.host,
    },
    ai: {
      configured: isGeminiConfigured(),
      model: env.gemini.model,
    },
    telephony: getTelephonyStatus(),
    telephonyProviders: providers,
    uploads: {
      maxMb: Math.round(env.upload.maxBytes / (1024 * 1024)),
      allowedTypes: ['JPG', 'PNG', 'WEBP', 'PDF'],
    },
  });
});

module.exports = { getSystemSettings };
