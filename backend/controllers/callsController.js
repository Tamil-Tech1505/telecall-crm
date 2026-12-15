const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { generateCode, normalizePhone } = require('../utils/codes');
const { logActivity } = require('../utils/activityLogger');
const { getAdapter, getTelephonyStatus } = require('../services/telephonyService');
const { RECORDINGS_DIR } = require('../middleware/upload');

const listCalls = asyncHandler(async (req, res) => {
  const { direction, status, search } = req.query;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('c.user_id = ?');
    params.push(req.user.id);
  }
  if (direction && ['inbound', 'outbound'].includes(direction)) {
    conditions.push('c.direction = ?');
    params.push(direction);
  }
  if (status) {
    conditions.push('c.status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(c.phone_number LIKE ? OR c.caller_name LIKE ? OR c.call_code LIKE ? OR l.student_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRow] = await query(
    `SELECT COUNT(*) AS total FROM calls c LEFT JOIN leads l ON l.id = c.lead_id ${where}`,
    params
  );

  const rows = await query(
    `SELECT c.*, u.name AS agent_name, l.student_name AS lead_name, l.lead_code,
            s.full_name AS student_name, co.name AS course_name
     FROM calls c
     LEFT JOIN users u ON u.id = c.user_id
     LEFT JOIN leads l ON l.id = c.lead_id
     LEFT JOIN students s ON s.id = c.student_id
     LEFT JOIN courses co ON co.id = l.course_id
     ${where}
     ORDER BY c.started_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendSuccess(res, rows, 'OK', 200, {
    page,
    limit,
    total: Number(countRow?.total || 0),
    totalPages: Math.ceil(Number(countRow?.total || 0) / limit) || 1,
    telephony: getTelephonyStatus(),
  });
});

const getCall = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT c.*, u.name AS agent_name, l.student_name AS lead_name, l.lead_code,
            s.full_name AS student_name, co.name AS course_name
     FROM calls c
     LEFT JOIN users u ON u.id = c.user_id
     LEFT JOIN leads l ON l.id = c.lead_id
     LEFT JOIN students s ON s.id = c.student_id
     LEFT JOIN courses co ON co.id = l.course_id
     WHERE c.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw new AppError('Call record not found', 404);
  if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) {
    throw new AppError('You do not have access to this call record.', 403);
  }

  const events = await query(
    'SELECT * FROM call_events WHERE call_id = ? ORDER BY occurred_at DESC',
    [id]
  );

  return sendSuccess(res, { ...rows[0], events });
});

const lookupCaller = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.query.phone || '');
  if (!phone) return sendSuccess(res, { found: false, student: null, lead: null, history: [] });

  const [students, leads, history] = await Promise.all([
    query('SELECT id, student_code, full_name, phone, email, city FROM students WHERE phone = ? LIMIT 1', [phone]),
    query(
      `SELECT l.id, l.lead_code, l.student_name, l.phone, l.status, l.priority, l.enquiry_date,
              l.notes, c.name AS course_name, u.name AS assigned_name
       FROM leads l
       LEFT JOIN courses c ON c.id = l.course_id
       LEFT JOIN users u ON u.id = l.assigned_to
       WHERE l.phone = ?
       ORDER BY l.created_at DESC
       LIMIT 1`,
      [phone]
    ),
    query(
      `SELECT id, call_code, direction, status, duration_seconds, notes, started_at
       FROM calls
       WHERE phone_number = ?
       ORDER BY started_at DESC
       LIMIT 5`,
      [phone]
    ),
  ]);

  return sendSuccess(res, {
    found: Boolean(students.length || leads.length),
    phone,
    student: students[0] || null,
    lead: leads[0] || null,
    history,
  });
});

const createCall = asyncHandler(async (req, res) => {
  const data = req.body;
  const cleanPhone = normalizePhone(data.phone_number);
  const callCode = generateCode('CL');

  let leadId = data.lead_id || null;
  let studentId = data.student_id || null;
  let callerName = data.caller_name || null;

  if (!studentId) {
    const st = await query('SELECT id, full_name FROM students WHERE phone = ? LIMIT 1', [cleanPhone]);
    if (st.length) {
      studentId = st[0].id;
      if (!callerName) callerName = st[0].full_name;
    }
  }
  if (!leadId) {
    const ld = await query('SELECT id, student_name FROM leads WHERE phone = ? ORDER BY created_at DESC LIMIT 1', [cleanPhone]);
    if (ld.length) {
      leadId = ld[0].id;
      if (!callerName) callerName = ld[0].student_name;
    }
  }

  const result = await query(
    `INSERT INTO calls
       (call_code, direction, lead_id, student_id, user_id, phone_number, caller_name, provider, is_demo_mode, status, duration_seconds, notes, transcript, started_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', 1, ?, ?, ?, ?, ?)`,
    [
      callCode,
      data.direction,
      leadId,
      studentId,
      req.user.id,
      cleanPhone,
      callerName,
      data.status,
      data.duration_seconds || 0,
      data.notes || null,
      data.transcript || null,
      data.started_at ? new Date(data.started_at) : new Date(),
    ]
  );

  await query(
    `INSERT INTO call_events (call_id, event_type, payload_json)
     VALUES (?, 'call.logged_manual', ?)`,
    [result.insertId, JSON.stringify({ status: data.status, direction: data.direction, mode: 'demo' })]
  );

  if (leadId) {
    await logActivity({
      userId: req.user.id,
      entityType: 'lead',
      entityId: leadId,
      action: 'call_logged',
      description: `Logged ${data.direction} call ${callCode} (${data.status}, ${data.duration_seconds || 0}s)`,
    });
  }

  if (data.follow_up_date && data.follow_up_time) {
    await query(
      `INSERT INTO follow_ups (lead_id, student_id, assigned_to, follow_up_date, follow_up_time, priority, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, 'Medium', 'Pending', ?, ?)`,
      [leadId, studentId, req.user.id, data.follow_up_date, data.follow_up_time, data.notes || 'Scheduled from call log', req.user.id]
    );
  }

  const rows = await query('SELECT * FROM calls WHERE id = ?', [result.insertId]);
  return sendSuccess(res, rows[0], 'Call logged successfully (manual/demo mode)', 201);
});

const initiateCall = asyncHandler(async (req, res) => {
  const data = req.body;
  const cleanPhone = normalizePhone(data.phone_number);
  const callCode = generateCode('CL');
  const status = getTelephonyStatus();
  const adapter = getAdapter(status.provider);

  const initResult = await adapter.initiateCall({ phoneNumber: cleanPhone, callCode });

  const result = await query(
    `INSERT INTO calls
       (call_code, direction, lead_id, student_id, user_id, phone_number, caller_name, provider, provider_call_id, is_demo_mode, status, notes)
     VALUES (?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      callCode,
      data.lead_id || null,
      data.student_id || null,
      req.user.id,
      cleanPhone,
      data.caller_name || null,
      initResult.provider,
      initResult.providerCallId,
      initResult.isDemoMode ? 1 : 0,
      initResult.status,
      data.notes || null,
    ]
  );

  await query(
    `INSERT INTO call_events (call_id, event_type, provider_event_id, payload_json)
     VALUES (?, 'call.initiated', ?, ?)`,
    [result.insertId, initResult.providerCallId, JSON.stringify(initResult)]
  );

  if (data.lead_id) {
    await logActivity({
      userId: req.user.id,
      entityType: 'lead',
      entityId: data.lead_id,
      action: 'call_initiated',
      description: `Initiated outbound call ${callCode} (${initResult.isDemoMode ? 'DEMO' : initResult.provider})`,
    });
  }

  const rows = await query('SELECT * FROM calls WHERE id = ?', [result.insertId]);
  return sendSuccess(
    res,
    { call: rows[0], providerInfo: initResult },
    initResult.message,
    201
  );
});

const handleTelephonyWebhook = asyncHandler(async (req, res) => {
  const providerKey = req.params.provider;
  const adapter = getAdapter(providerKey);

  if (providerKey !== 'manual') {
    const sig = req.headers['x-webhook-signature'] || req.headers['x-signature'];
    const verified = adapter.verifyWebhookSignature(req.rawBody || JSON.stringify(req.body), sig);
    if (!verified) {
      throw new AppError('Invalid or missing webhook signature', 401);
    }
  }

  const event = adapter.parseWebhookPayload(req.body || {});
  if (!event.externalEventId) {
    throw new AppError('Webhook event_id is required', 400);
  }

  // Idempotency check against duplicate webhook events
  const dup = await query(
    'SELECT id FROM webhook_events WHERE provider = ? AND external_event_id = ? LIMIT 1',
    [providerKey, event.externalEventId]
  );
  if (dup.length) {
    return sendSuccess(res, { duplicate: true }, 'Duplicate webhook ignored');
  }

  const whInsert = await query(
    `INSERT INTO webhook_events (provider, external_event_id, event_type, payload_json, processed)
     VALUES (?, ?, ?, ?, 0)`,
    [providerKey, event.externalEventId, event.eventType, JSON.stringify(req.body || {})]
  );

  const cleanPhone = normalizePhone(event.phoneNumber);
  let matchedCall = null;
  if (event.providerCallId) {
    const found = await query(
      'SELECT * FROM calls WHERE provider = ? AND provider_call_id = ? LIMIT 1',
      [providerKey, event.providerCallId]
    );
    matchedCall = found[0] || null;
  }

  let matchedStudent = null;
  let matchedLead = null;
  if (cleanPhone) {
    const st = await query('SELECT * FROM students WHERE phone = ? LIMIT 1', [cleanPhone]);
    matchedStudent = st[0] || null;
    const ld = await query('SELECT * FROM leads WHERE phone = ? ORDER BY created_at DESC LIMIT 1', [cleanPhone]);
    matchedLead = ld[0] || null;
  }

  // Auto-create lead enquiry on inbound call from unknown number
  if (!matchedStudent && !matchedLead && event.direction === 'inbound' && cleanPhone) {
    const newLeadCode = generateCode('LD');
    const leadRes = await query(
      `INSERT INTO leads (lead_code, student_name, phone, source, status, priority, enquiry_date, notes)
       VALUES (?, ?, ?, 'Other', 'New', 'High', CURDATE(), 'Auto-created from inbound call webhook')`,
      [newLeadCode, event.callerName || `Caller ${cleanPhone}`, cleanPhone]
    );
    matchedLead = { id: leadRes.insertId, lead_code: newLeadCode, student_name: event.callerName || `Caller ${cleanPhone}` };
  }

  let callId = matchedCall?.id || null;
  const allowedStatus = ['Initiated', 'Ringing', 'Answered', 'Busy', 'No Answer', 'Failed', 'Completed'].includes(event.status)
    ? event.status
    : 'Ringing';

  if (matchedCall) {
    await query(
      `UPDATE calls
       SET status = ?, duration_seconds = GREATEST(duration_seconds, ?),
           ended_at = CASE WHEN ? IN ('Completed', 'Failed', 'Busy', 'No Answer') THEN NOW() ELSE ended_at END
       WHERE id = ?`,
      [allowedStatus, event.durationSeconds || 0, allowedStatus, matchedCall.id]
    );
  } else {
    const callCode = generateCode('CL');
    const cRes = await query(
      `INSERT INTO calls
         (call_code, direction, lead_id, student_id, phone_number, caller_name, provider, provider_call_id, is_demo_mode, status, duration_seconds, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        callCode,
        event.direction,
        matchedLead?.id || null,
        matchedStudent?.id || null,
        cleanPhone || 'unknown',
        event.callerName || matchedStudent?.full_name || matchedLead?.student_name || null,
        providerKey,
        event.providerCallId,
        providerKey === 'manual' ? 1 : 0,
        allowedStatus,
        event.durationSeconds || 0,
        event.notes,
      ]
    );
    callId = cRes.insertId;
  }

  await query(
    `INSERT INTO call_events (call_id, event_type, provider_event_id, payload_json)
     VALUES (?, ?, ?, ?)`,
    [callId, event.eventType, event.externalEventId, JSON.stringify(event)]
  );

  await query('UPDATE webhook_events SET processed = 1, processed_at = NOW() WHERE id = ?', [whInsert.insertId]);

  return sendSuccess(res, {
    callId,
    matchedStudent: matchedStudent ? { id: matchedStudent.id, full_name: matchedStudent.full_name } : null,
    matchedLead: matchedLead ? { id: matchedLead.id, lead_code: matchedLead.lead_code } : null,
  }, 'Webhook processed');
});

const getTelephonyConfig = asyncHandler(async (_req, res) => {
  return sendSuccess(res, getTelephonyStatus());
});

const uploadCallRecording = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!req.file) {
    throw new AppError('Please attach an audio recording file.', 400);
  }

  const rows = await query('SELECT id, call_code, user_id, recording_stored_name FROM calls WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) {
    fs.unlink(req.file.path, () => {});
    throw new AppError('Call record not found', 404);
  }
  const call = rows[0];
  if (req.user.role !== 'admin' && call.user_id && call.user_id !== req.user.id) {
    fs.unlink(req.file.path, () => {});
    throw new AppError('You do not have permission to attach a recording to this call.', 403);
  }

  // Delete previous recording file if replaced
  if (call.recording_stored_name) {
    const oldPath = path.resolve(RECORDINGS_DIR, path.basename(call.recording_stored_name));
    if (oldPath.startsWith(RECORDINGS_DIR) && fs.existsSync(oldPath)) {
      fs.unlink(oldPath, () => {});
    }
  }

  const baseMime = String(req.file.mimetype || 'audio/webm').split(';')[0].trim().toLowerCase();
  const originalName = path.basename(req.file.originalname || `recording-${call.call_code}.webm`).slice(0, 255);

  await query(
    `UPDATE calls
     SET recording_original_name = ?, recording_stored_name = ?, recording_mime_type = ?, recording_size = ?
     WHERE id = ?`,
    [originalName, req.file.filename, baseMime, req.file.size, id]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'call',
    entityId: id,
    action: 'recording_uploaded',
    description: `Attached call recording to ${call.call_code}`,
  });

  const updated = await query(
    'SELECT id, call_code, recording_original_name, recording_mime_type, recording_size FROM calls WHERE id = ?',
    [id]
  );
  return sendSuccess(res, updated[0], 'Call recording saved directly in CRM', 200);
});

const streamCallRecording = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    'SELECT id, user_id, recording_original_name, recording_stored_name, recording_mime_type FROM calls WHERE id = ? LIMIT 1',
    [id]
  );
  if (!rows.length || !rows[0].recording_stored_name) {
    throw new AppError('Call recording not found', 404);
  }
  const call = rows[0];
  if (req.user.role !== 'admin' && call.user_id && call.user_id !== req.user.id) {
    throw new AppError('You do not have permission to access this recording.', 403);
  }

  const resolved = path.resolve(RECORDINGS_DIR, path.basename(call.recording_stored_name));
  if (!resolved.startsWith(RECORDINGS_DIR) || !fs.existsSync(resolved)) {
    throw new AppError('Recording file not found on server.', 404);
  }

  res.setHeader('Content-Type', call.recording_mime_type || 'audio/webm');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(call.recording_original_name || 'recording.webm')}"`);
  return res.sendFile(resolved);
});

module.exports = {
  listCalls,
  getCall,
  lookupCaller,
  createCall,
  initiateCall,
  handleTelephonyWebhook,
  getTelephonyConfig,
  uploadCallRecording,
  streamCallRecording,
};
