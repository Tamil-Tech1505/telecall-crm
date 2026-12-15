const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { generateCode, normalizePhone } = require('../utils/codes');
const { logActivity } = require('../utils/activityLogger');

const listStudents = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 15, 1), 100);
  const offset = (page - 1) * limit;
  const search = req.query.search || '';

  const conditions = [];
  const params = [];

  if (search) {
    conditions.push('(s.full_name LIKE ? OR s.phone LIKE ? OR s.email LIKE ? OR s.student_code LIKE ? OR s.city LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [countRow] = await query(`SELECT COUNT(*) AS total FROM students s ${where}`, params);
  const rows = await query(
    `SELECT s.*,
            (SELECT COUNT(*) FROM registrations r WHERE r.student_id = s.id) AS registration_count,
            (SELECT COUNT(*) FROM leads l WHERE l.student_id = s.id) AS lead_count,
            (SELECT COUNT(*) FROM documents d WHERE d.student_id = s.id) AS document_count
     FROM students s
     ${where}
     ORDER BY s.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendSuccess(res, rows, 'OK', 200, {
    page,
    limit,
    total: Number(countRow?.total || 0),
    totalPages: Math.ceil(Number(countRow?.total || 0) / limit) || 1,
  });
});

const getStudent = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query('SELECT * FROM students WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) throw new AppError('Student not found', 404);

  const [leads, registrations, calls, documents, payments] = await Promise.all([
    query(
      `SELECT l.*, c.name AS course_name, u.name AS assigned_name
       FROM leads l
       LEFT JOIN courses c ON c.id = l.course_id
       LEFT JOIN users u ON u.id = l.assigned_to
       WHERE l.student_id = ?
       ORDER BY l.created_at DESC`,
      [id]
    ),
    query(
      `SELECT r.*, c.name AS course_name, c.code AS course_code
       FROM registrations r
       JOIN courses c ON c.id = r.course_id
       WHERE r.student_id = ?
       ORDER BY r.created_at DESC`,
      [id]
    ),
    query(
      `SELECT c.*, u.name AS agent_name
       FROM calls c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.student_id = ?
       ORDER BY c.started_at DESC
       LIMIT 20`,
      [id]
    ),
    query(
      `SELECT id, student_id, registration_id, doc_type, original_name, mime_type, file_size, created_at
       FROM documents
       WHERE student_id = ?
       ORDER BY created_at DESC`,
      [id]
    ),
    query(
      `SELECT p.*, r.registration_number
       FROM payments p
       JOIN registrations r ON r.id = p.registration_id
       WHERE p.student_id = ?
       ORDER BY p.payment_date DESC, p.created_at DESC`,
      [id]
    ),
  ]);

  return sendSuccess(res, { ...rows[0], leads, registrations, calls, documents, payments });
});

const createStudent = asyncHandler(async (req, res) => {
  const data = req.body;
  const cleanPhone = normalizePhone(data.phone);
  const studentCode = generateCode('ST');

  const result = await query(
    `INSERT INTO students
       (student_code, full_name, dob, gender, phone, email, address, city, state, pin_code, qualification, institution_name, year_of_passing, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      studentCode,
      data.full_name,
      data.dob || null,
      data.gender || null,
      cleanPhone,
      data.email || null,
      data.address || null,
      data.city || null,
      data.state || null,
      data.pin_code || null,
      data.qualification || null,
      data.institution_name || null,
      data.year_of_passing ? Number(data.year_of_passing) : null,
      data.notes || null,
      req.user.id,
    ]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'student',
    entityId: result.insertId,
    action: 'created',
    description: `Created student profile ${studentCode} (${data.full_name})`,
  });

  const rows = await query('SELECT * FROM students WHERE id = ?', [result.insertId]);
  return sendSuccess(res, rows[0], 'Student created successfully', 201);
});

const updateStudent = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT id, student_code FROM students WHERE id = ?', [id]);
  if (!existing.length) throw new AppError('Student not found', 404);

  const data = req.body;
  const cleanPhone = normalizePhone(data.phone);

  await query(
    `UPDATE students
     SET full_name = ?, dob = ?, gender = ?, phone = ?, email = ?, address = ?, city = ?, state = ?,
         pin_code = ?, qualification = ?, institution_name = ?, year_of_passing = ?, notes = ?
     WHERE id = ?`,
    [
      data.full_name,
      data.dob || null,
      data.gender || null,
      cleanPhone,
      data.email || null,
      data.address || null,
      data.city || null,
      data.state || null,
      data.pin_code || null,
      data.qualification || null,
      data.institution_name || null,
      data.year_of_passing ? Number(data.year_of_passing) : null,
      data.notes || null,
      id,
    ]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'student',
    entityId: id,
    action: 'updated',
    description: `Updated student profile ${existing[0].student_code}`,
  });

  const rows = await query('SELECT * FROM students WHERE id = ?', [id]);
  return sendSuccess(res, rows[0], 'Student updated successfully');
});

module.exports = { listStudents, getStudent, createStudent, updateStudent };
