const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');

const listFollowUps = asyncHandler(async (req, res) => {
  const { bucket, status } = req.query;
  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('f.assigned_to = ?');
    params.push(req.user.id);
  }
  if (status) {
    conditions.push('f.status = ?');
    params.push(status);
  }

  if (bucket === 'today') {
    conditions.push("f.status = 'Pending' AND f.follow_up_date = CURDATE()");
  } else if (bucket === 'overdue') {
    conditions.push("f.status = 'Pending' AND f.follow_up_date < CURDATE()");
  } else if (bucket === 'upcoming') {
    conditions.push("f.status = 'Pending' AND f.follow_up_date > CURDATE()");
  } else if (bucket === 'completed') {
    conditions.push("f.status = 'Completed'");
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT f.*,
            COALESCE(l.student_name, s.full_name) AS contact_name,
            COALESCE(l.phone, s.phone) AS phone,
            l.lead_code, co.name AS course_name,
            u.name AS assigned_name
     FROM follow_ups f
     LEFT JOIN leads l ON l.id = f.lead_id
     LEFT JOIN students s ON s.id = f.student_id
     LEFT JOIN courses co ON co.id = l.course_id
     LEFT JOIN users u ON u.id = f.assigned_to
     ${where}
     ORDER BY f.follow_up_date ASC, f.follow_up_time ASC
     LIMIT 200`,
    params
  );

  const summaryScope = req.user.role === 'admin' ? '' : 'AND assigned_to = ?';
  const summaryParams = req.user.role === 'admin' ? [] : [req.user.id];
  const [counts] = await query(
    `SELECT
       SUM(CASE WHEN status = 'Pending' AND follow_up_date = CURDATE() THEN 1 ELSE 0 END) AS today,
       SUM(CASE WHEN status = 'Pending' AND follow_up_date < CURDATE() THEN 1 ELSE 0 END) AS overdue,
       SUM(CASE WHEN status = 'Pending' AND follow_up_date > CURDATE() THEN 1 ELSE 0 END) AS upcoming,
       SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
     FROM follow_ups
     WHERE 1=1 ${summaryScope}`,
    summaryParams
  );

  return sendSuccess(res, rows, 'OK', 200, { counts });
});

const createFollowUp = asyncHandler(async (req, res) => {
  const data = req.body;
  const assignedTo = req.user.role === 'admin' ? data.assigned_to || req.user.id : req.user.id;

  const result = await query(
    `INSERT INTO follow_ups
       (lead_id, student_id, assigned_to, follow_up_date, follow_up_time, priority, status, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.lead_id || null,
      data.student_id || null,
      assignedTo,
      data.follow_up_date,
      data.follow_up_time,
      data.priority,
      data.status,
      data.notes || null,
      req.user.id,
    ]
  );

  if (data.lead_id) {
    await query("UPDATE leads SET status = 'Follow-up' WHERE id = ? AND status IN ('New', 'Contacted', 'Interested')", [data.lead_id]);
    await logActivity({
      userId: req.user.id,
      entityType: 'lead',
      entityId: data.lead_id,
      action: 'followup_scheduled',
      description: `Scheduled follow-up for ${data.follow_up_date} at ${data.follow_up_time}`,
    });
  }

  const rows = await query(
    `SELECT f.*, COALESCE(l.student_name, s.full_name) AS contact_name, u.name AS assigned_name
     FROM follow_ups f
     LEFT JOIN leads l ON l.id = f.lead_id
     LEFT JOIN students s ON s.id = f.student_id
     LEFT JOIN users u ON u.id = f.assigned_to
     WHERE f.id = ?`,
    [result.insertId]
  );

  return sendSuccess(res, rows[0], 'Follow-up scheduled successfully', 201);
});

const updateFollowUp = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT * FROM follow_ups WHERE id = ? LIMIT 1', [id]);
  if (!existing.length) throw new AppError('Follow-up not found', 404);
  if (req.user.role !== 'admin' && existing[0].assigned_to !== req.user.id) {
    throw new AppError('You do not have permission to update this follow-up.', 403);
  }

  const data = req.body;
  const assignedTo = req.user.role === 'admin' ? data.assigned_to || existing[0].assigned_to : existing[0].assigned_to;
  const completedAt = data.status === 'Completed' ? new Date() : existing[0].completed_at;

  await query(
    `UPDATE follow_ups
     SET assigned_to = ?, follow_up_date = ?, follow_up_time = ?, priority = ?, status = ?, notes = ?, completed_at = ?
     WHERE id = ?`,
    [
      assignedTo,
      data.follow_up_date,
      data.follow_up_time,
      data.priority,
      data.status,
      data.notes || null,
      completedAt,
      id,
    ]
  );

  if (existing[0].lead_id && data.status === 'Completed') {
    await logActivity({
      userId: req.user.id,
      entityType: 'lead',
      entityId: existing[0].lead_id,
      action: 'followup_completed',
      description: `Completed follow-up scheduled for ${data.follow_up_date}`,
    });
  }

  const rows = await query('SELECT * FROM follow_ups WHERE id = ?', [id]);
  return sendSuccess(res, rows[0], 'Follow-up updated successfully');
});

module.exports = { listFollowUps, createFollowUp, updateFollowUp };
