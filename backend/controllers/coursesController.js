const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');

const listCourses = asyncHandler(async (req, res) => {
  const { search, status, mode } = req.query;
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push('(c.name LIKE ? OR c.code LIKE ? OR c.description LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (status && ['active', 'inactive'].includes(status)) {
    conditions.push('c.status = ?');
    params.push(status);
  }
  if (mode && ['online', 'offline', 'hybrid'].includes(mode)) {
    conditions.push('c.mode = ?');
    params.push(mode);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT c.*,
            (SELECT COUNT(*) FROM leads l WHERE l.course_id = c.id) AS lead_count,
            (SELECT COUNT(*) FROM registrations r WHERE r.course_id = c.id) AS registration_count
     FROM courses c
     ${where}
     ORDER BY c.created_at DESC`,
    params
  );

  return sendSuccess(res, rows);
});

const getCourse = asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT c.*,
            (SELECT COUNT(*) FROM leads l WHERE l.course_id = c.id) AS lead_count,
            (SELECT COUNT(*) FROM registrations r WHERE r.course_id = c.id) AS registration_count
     FROM courses c
     WHERE c.id = ? LIMIT 1`,
    [Number(req.params.id)]
  );
  if (!rows.length) throw new AppError('Course not found', 404);
  return sendSuccess(res, rows[0]);
});

const createCourse = asyncHandler(async (req, res) => {
  const { name, code, description, duration, fee, mode, status } = req.body;
  const result = await query(
    `INSERT INTO courses (name, code, description, duration, fee, mode, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name, code.toUpperCase(), description || null, duration, fee, mode, status]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'course',
    entityId: result.insertId,
    action: 'created',
    description: `Created course ${name} (${code.toUpperCase()})`,
  });

  const rows = await query('SELECT * FROM courses WHERE id = ?', [result.insertId]);
  return sendSuccess(res, rows[0], 'Course created successfully', 201);
});

const updateCourse = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT * FROM courses WHERE id = ?', [id]);
  if (!existing.length) throw new AppError('Course not found', 404);

  const { name, code, description, duration, fee, mode, status } = req.body;
  await query(
    `UPDATE courses
     SET name = ?, code = ?, description = ?, duration = ?, fee = ?, mode = ?, status = ?
     WHERE id = ?`,
    [name, code.toUpperCase(), description || null, duration, fee, mode, status, id]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'course',
    entityId: id,
    action: 'updated',
    description: `Updated course ${name}`,
  });

  const rows = await query('SELECT * FROM courses WHERE id = ?', [id]);
  return sendSuccess(res, rows[0], 'Course updated successfully');
});

const deleteCourse = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT id, name FROM courses WHERE id = ?', [id]);
  if (!existing.length) throw new AppError('Course not found', 404);

  const [usage] = await query(
    `SELECT
       (SELECT COUNT(*) FROM leads WHERE course_id = ?) AS leads,
       (SELECT COUNT(*) FROM registrations WHERE course_id = ?) AS regs`,
    [id, id]
  );
  if (Number(usage.regs) > 0 || Number(usage.leads) > 0) {
    throw new AppError('Cannot delete course while it is linked to leads or registrations. Mark it inactive instead.', 409);
  }

  await query('DELETE FROM courses WHERE id = ?', [id]);
  await logActivity({
    userId: req.user.id,
    entityType: 'course',
    entityId: id,
    action: 'deleted',
    description: `Deleted course ${existing[0].name}`,
  });

  return sendSuccess(res, null, 'Course deleted successfully');
});

module.exports = { listCourses, getCourse, createCourse, updateCourse, deleteCourse };
