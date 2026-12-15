const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');

const listRegistrationFollowUps = asyncHandler(async (req, res) => {
  const { bucket, status, stage, search } = req.query;
  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('rf.assigned_to = ?');
    params.push(req.user.id);
  }
  if (status) {
    conditions.push('rf.status = ?');
    params.push(status);
  }
  if (stage) {
    conditions.push('rf.stage = ?');
    params.push(stage);
  }
  if (search) {
    conditions.push('(s.full_name LIKE ? OR s.phone LIKE ? OR r.registration_number LIKE ? OR c.name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  if (bucket === 'today') {
    conditions.push("rf.status = 'Pending' AND rf.follow_up_date = CURDATE()");
  } else if (bucket === 'overdue') {
    conditions.push("rf.status = 'Pending' AND rf.follow_up_date < CURDATE()");
  } else if (bucket === 'upcoming') {
    conditions.push("rf.status = 'Pending' AND rf.follow_up_date > CURDATE()");
  } else if (bucket === 'completed') {
    conditions.push("rf.status = 'Completed'");
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT rf.*,
            r.registration_number, r.status AS registration_status, r.payment_status, r.remaining_amount, r.net_fee,
            s.full_name AS student_name, s.phone, s.student_code,
            c.name AS course_name,
            u.name AS assigned_name
     FROM registration_follow_ups rf
     JOIN registrations r ON r.id = rf.registration_id
     JOIN students s ON s.id = rf.student_id
     JOIN courses c ON c.id = r.course_id
     LEFT JOIN users u ON u.id = rf.assigned_to
     ${where}
     ORDER BY rf.follow_up_date ASC, rf.follow_up_time ASC
     LIMIT 300`,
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
     FROM registration_follow_ups
     WHERE 1=1 ${summaryScope}`,
    summaryParams
  );

  return sendSuccess(res, rows, 'OK', 200, { counts });
});

const createRegistrationFollowUp = asyncHandler(async (req, res) => {
  const data = req.body;
  const regRows = await query(
    'SELECT id, student_id, registration_number, created_by FROM registrations WHERE id = ? LIMIT 1',
    [data.registration_id]
  );
  if (!regRows.length) throw new AppError('Registration not found', 404);
  const reg = regRows[0];

  const assignedTo = req.user.role === 'admin' ? data.assigned_to || reg.created_by || req.user.id : req.user.id;

  const result = await query(
    `INSERT INTO registration_follow_ups
       (registration_id, student_id, assigned_to, stage, follow_up_date, follow_up_time, priority, status, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      reg.id,
      reg.student_id,
      assignedTo,
      data.stage,
      data.follow_up_date,
      data.follow_up_time,
      data.priority,
      data.status,
      data.notes || null,
      req.user.id,
    ]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'registration',
    entityId: reg.id,
    action: 'reg_followup_scheduled',
    description: `Scheduled ${data.stage.replace('_', ' ')} follow-up for ${reg.registration_number} on ${data.follow_up_date}`,
  });

  const rows = await query(
    `SELECT rf.*, r.registration_number, s.full_name AS student_name, u.name AS assigned_name
     FROM registration_follow_ups rf
     JOIN registrations r ON r.id = rf.registration_id
     JOIN students s ON s.id = rf.student_id
     LEFT JOIN users u ON u.id = rf.assigned_to
     WHERE rf.id = ?`,
    [result.insertId]
  );

  return sendSuccess(res, rows[0], 'Registration follow-up scheduled', 201);
});

const updateRegistrationFollowUp = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT * FROM registration_follow_ups WHERE id = ? LIMIT 1', [id]);
  if (!existing.length) throw new AppError('Registration follow-up not found', 404);
  if (req.user.role !== 'admin' && existing[0].assigned_to !== req.user.id) {
    throw new AppError('You do not have permission to update this registration follow-up.', 403);
  }

  const data = req.body;
  const assignedTo = req.user.role === 'admin' ? data.assigned_to || existing[0].assigned_to : existing[0].assigned_to;
  const completedAt = data.status === 'Completed' ? new Date() : existing[0].completed_at;

  await query(
    `UPDATE registration_follow_ups
     SET assigned_to = ?, stage = ?, follow_up_date = ?, follow_up_time = ?,
         priority = ?, status = ?, notes = ?, completed_at = ?
     WHERE id = ?`,
    [
      assignedTo,
      data.stage,
      data.follow_up_date,
      data.follow_up_time,
      data.priority,
      data.status,
      data.notes || null,
      completedAt,
      id,
    ]
  );

  const rows = await query('SELECT * FROM registration_follow_ups WHERE id = ?', [id]);
  return sendSuccess(res, rows[0], 'Registration follow-up updated');
});

const deleteRegistrationFollowUp = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT id FROM registration_follow_ups WHERE id = ? LIMIT 1', [id]);
  if (!existing.length) throw new AppError('Registration follow-up not found', 404);

  await query('DELETE FROM registration_follow_ups WHERE id = ?', [id]);
  return sendSuccess(res, null, 'Registration follow-up deleted');
});

module.exports = {
  listRegistrationFollowUps,
  createRegistrationFollowUp,
  updateRegistrationFollowUp,
  deleteRegistrationFollowUp,
};
