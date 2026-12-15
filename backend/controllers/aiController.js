const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const {
  isGeminiConfigured,
  generateCallSummary,
  analyzeLead,
  generateFollowUpMessage,
  askCrmAssistant,
} = require('../services/geminiService');

const getStatus = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    configured: isGeminiConfigured(),
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
    history: await query(
      `SELECT id, feature_type, call_id, lead_id, model_name, created_at
       FROM ai_summaries
       ORDER BY created_at DESC
       LIMIT 10`
    ),
  });
});

const callSummary = asyncHandler(async (req, res) => {
  const { call_id, transcript } = req.body;
  if (call_id) {
    const rows = await query('SELECT id, user_id FROM calls WHERE id = ? LIMIT 1', [call_id]);
    if (!rows.length) throw new AppError('Call not found', 404);
    if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) {
      throw new AppError('You do not have permission to analyze this call.', 403);
    }
  }

  const { parsed, modelName } = await generateCallSummary(transcript);
  await query(
    `INSERT INTO ai_summaries (user_id, feature_type, call_id, prompt_excerpt, result_json, model_name)
     VALUES (?, 'call_summary', ?, ?, ?, ?)`,
    [req.user.id, call_id || null, transcript.slice(0, 300), JSON.stringify(parsed), modelName]
  );

  return sendSuccess(res, parsed, 'AI call summary generated');
});

const leadAnalysis = asyncHandler(async (req, res) => {
  const { lead_id } = req.body;
  const rows = await query(
    `SELECT l.id, l.lead_code, l.student_name, l.city, l.source, l.status, l.priority,
            l.enquiry_date, l.notes, l.assigned_to, c.name AS course_name, c.duration AS course_duration
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     WHERE l.id = ? LIMIT 1`,
    [lead_id]
  );
  if (!rows.length) throw new AppError('Lead not found', 404);
  const lead = rows[0];
  if (req.user.role !== 'admin' && lead.assigned_to !== req.user.id) {
    throw new AppError('You do not have permission to analyze this lead.', 403);
  }

  const { parsed, modelName } = await analyzeLead(lead);
  await query(
    `INSERT INTO ai_summaries (user_id, feature_type, lead_id, prompt_excerpt, result_json, model_name)
     VALUES (?, 'lead_analysis', ?, ?, ?, ?)`,
    [req.user.id, lead_id, `Lead ${lead.lead_code}`, JSON.stringify(parsed), modelName]
  );

  return sendSuccess(res, parsed, 'AI lead analysis generated');
});

const followupMessage = asyncHandler(async (req, res) => {
  const { lead_id, tone, channel } = req.body;
  const rows = await query(
    `SELECT l.id, l.lead_code, l.student_name, l.status, l.source, l.notes, l.assigned_to,
            c.name AS course_name, c.duration AS course_duration
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     WHERE l.id = ? LIMIT 1`,
    [lead_id]
  );
  if (!rows.length) throw new AppError('Lead not found', 404);
  const lead = rows[0];
  if (req.user.role !== 'admin' && lead.assigned_to !== req.user.id) {
    throw new AppError('You do not have permission to generate a message for this lead.', 403);
  }

  const { parsed, modelName } = await generateFollowUpMessage({ lead, tone, channel });
  await query(
    `INSERT INTO ai_summaries (user_id, feature_type, lead_id, prompt_excerpt, result_json, model_name)
     VALUES (?, 'followup_message', ?, ?, ?, ?)`,
    [req.user.id, lead_id, `${channel}/${tone} for ${lead.lead_code}`, JSON.stringify(parsed), modelName]
  );

  return sendSuccess(res, parsed, 'AI follow-up message generated');
});

const askAssistant = asyncHandler(async (req, res) => {
  const { question } = req.body;
  const isAdmin = req.user.role === 'admin';
  const uid = req.user.id;

  const [
    [leadStats],
    [callStats],
    [fuStats],
    statusBreakdown,
    topCourses,
  ] = await Promise.all([
    query(`SELECT COUNT(*) AS total, SUM(CASE WHEN status='Registered' THEN 1 ELSE 0 END) AS registered FROM leads ${isAdmin ? '' : 'WHERE assigned_to = ?'}`, isAdmin ? [] : [uid]),
    query(`SELECT COUNT(*) AS total, SUM(CASE WHEN direction='inbound' THEN 1 ELSE 0 END) AS inbound, SUM(CASE WHEN direction='outbound' THEN 1 ELSE 0 END) AS outbound FROM calls ${isAdmin ? '' : 'WHERE user_id = ?'}`, isAdmin ? [] : [uid]),
    query(`SELECT SUM(CASE WHEN status='Pending' AND follow_up_date=CURDATE() THEN 1 ELSE 0 END) AS due_today, SUM(CASE WHEN status='Pending' AND follow_up_date<CURDATE() THEN 1 ELSE 0 END) AS overdue FROM follow_ups ${isAdmin ? '' : 'WHERE assigned_to = ?'}`, isAdmin ? [] : [uid]),
    query(`SELECT status, COUNT(*) AS count FROM leads ${isAdmin ? '' : 'WHERE assigned_to = ?'} GROUP BY status`, isAdmin ? [] : [uid]),
    query(`SELECT COALESCE(c.name, 'Unassigned') AS course, COUNT(*) AS enquiries FROM leads l LEFT JOIN courses c ON c.id=l.course_id ${isAdmin ? '' : 'WHERE l.assigned_to = ?'} GROUP BY COALESCE(c.name, 'Unassigned') ORDER BY enquiries DESC LIMIT 5`, isAdmin ? [] : [uid]),
  ]);

  const contextSummary = {
    role: req.user.role,
    leads: leadStats,
    calls: callStats,
    followUps: fuStats,
    leadStatusBreakdown: statusBreakdown,
    topCourses,
  };

  const { parsed, modelName } = await askCrmAssistant({
    question,
    contextSummary,
    userRole: req.user.role,
  });

  await query(
    `INSERT INTO ai_summaries (user_id, feature_type, prompt_excerpt, result_json, model_name)
     VALUES (?, 'crm_assistant', ?, ?, ?)`,
    [req.user.id, question.slice(0, 300), JSON.stringify(parsed), modelName]
  );

  return sendSuccess(res, parsed, 'AI assistant responded');
});

module.exports = { getStatus, callSummary, leadAnalysis, followupMessage, askAssistant };
