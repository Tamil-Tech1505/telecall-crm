const crypto = require('crypto');
const { env } = require('../config/env');

class ManualDemoAdapter {
  constructor() {
    this.key = 'manual';
    this.mode = 'demo';
  }

  isConfigured() {
    return true;
  }

  async initiateCall({ phoneNumber, callCode }) {
    return {
      provider: this.key,
      mode: this.mode,
      isDemoMode: true,
      providerCallId: `DEMO-${callCode}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      status: 'Initiated',
      message: `Demo/Manual call logged for ${phoneNumber}. Connect a live telephony provider to place real PSTN calls.`,
    };
  }

  verifyWebhookSignature() {
    return true;
  }

  parseWebhookPayload(body) {
    return {
      externalEventId: body.event_id || body.eventId || `manual-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventType: body.event_type || body.eventType || 'call.inbound',
      providerCallId: body.call_id || body.callId || null,
      direction: body.direction === 'outbound' ? 'outbound' : 'inbound',
      phoneNumber: body.from || body.phone_number || body.caller_number || '',
      status: body.status || 'Ringing',
      durationSeconds: Number(body.duration_seconds || body.duration || 0),
      callerName: body.caller_name || null,
      notes: body.notes || null,
    };
  }
}

class GenericWebhookAdapter {
  constructor() {
    this.key = 'generic_webhook';
    this.mode = 'live';
  }

  isConfigured() {
    return Boolean(env.telephony.apiBaseUrl && env.telephony.apiKey);
  }

  async initiateCall({ phoneNumber, callCode }) {
    if (!this.isConfigured()) {
      const err = new Error('Live telephony provider is not configured. Set TELEPHONY_API_BASE_URL and TELEPHONY_API_KEY in backend/.env.');
      err.statusCode = 503;
      throw err;
    }

    const response = await fetch(`${env.telephony.apiBaseUrl.replace(/\/$/, '')}/calls`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.telephony.apiKey}`,
      },
      body: JSON.stringify({
        to: phoneNumber,
        reference_id: callCode,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      const err = new Error(`Telephony provider rejected call request: ${text.slice(0, 200)}`);
      err.statusCode = 502;
      throw err;
    }

    const data = await response.json();
    return {
      provider: this.key,
      mode: 'live',
      isDemoMode: false,
      providerCallId: data.call_id || data.id || null,
      status: 'Initiated',
      message: `Outbound call initiated via ${this.key}.`,
    };
  }

  verifyWebhookSignature(rawBody, signatureHeader) {
    if (!env.telephony.webhookSecret) {
      return false;
    }
    if (!signatureHeader) return false;
    const expected = crypto
      .createHmac('sha256', env.telephony.webhookSecret)
      .update(rawBody || '')
      .digest('hex');
    const provided = String(signatureHeader).replace(/^sha256=/, '');
    if (expected.length !== provided.length) return false;
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
  }

  parseWebhookPayload(body) {
    return {
      externalEventId: String(body.event_id || body.eventId || ''),
      eventType: String(body.event_type || body.eventType || 'call.event'),
      providerCallId: body.call_id || body.callId || null,
      direction: body.direction === 'outbound' ? 'outbound' : 'inbound',
      phoneNumber: body.from || body.phone_number || body.caller_number || '',
      status: body.status || 'Ringing',
      durationSeconds: Number(body.duration_seconds || body.duration || 0),
      callerName: body.caller_name || null,
      notes: body.notes || null,
    };
  }
}

const adapters = {
  manual: new ManualDemoAdapter(),
  generic_webhook: new GenericWebhookAdapter(),
};

function getAdapter(providerKey) {
  const key = providerKey || env.telephony.provider || 'manual';
  return adapters[key] || adapters.manual;
}

function getTelephonyStatus() {
  const activeKey = env.telephony.provider || 'manual';
  const adapter = getAdapter(activeKey);
  return {
    provider: activeKey,
    mode: adapter.key === 'manual' ? 'demo' : env.telephony.mode,
    configured: adapter.isConfigured(),
    webhookSecretConfigured: Boolean(env.telephony.webhookSecret),
    availableProviders: Object.keys(adapters),
  };
}

module.exports = { getAdapter, getTelephonyStatus };
