const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { generateCode, normalizePhone } = require('../utils/codes');
const { logActivity } = require('../utils/activityLogger');
const { toCsv } = require('../utils/csv');

function buildLeadFilters(reqQuery, user) {
  const conditions = [];
  const params = [];

  if (user.role !== 'admin') {
    conditions.push('l.assigned_to = ?');
    params.push(user.id);
  } else if (reqQuery.assigned_to) {
    if (reqQuery.assigned_to === 'unassigned') {
      conditions.push('l.assigned_to IS NULL');
    } else {
      conditions.push('l.assigned_to = ?');
      params.push(Number(reqQuery.assigned_to));
    }
  }

  if (reqQuery.course_id) {
    conditions.push('l.course_id = ?');
    params.push(Number(reqQuery.course_id));
  }
  if (reqQuery.source) {
    conditions.push('l.source = ?');
    params.push(reqQuery.source);
  }
  if (reqQuery.status) {
    conditions.push('l.status = ?');
    params.push(reqQuery.status);
  }
  if (reqQuery.priority) {
    conditions.push('l.priority = ?');
    params.push(reqQuery.priority);
  }
  if (reqQuery.search) {
    conditions.push('(l.student_name LIKE ? OR l.phone LIKE ? OR l.email LIKE ? OR l.lead_code LIKE ? OR l.city LIKE ?)');
    const like = `%${reqQuery.search}%`;
    params.push(like, like, like, like, like);
  }

  return {
    where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

const listLeads = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 15, 1), 100);
  const offset = (page - 1) * limit;

  const { where, params } = buildLeadFilters(req.query, req.user);

  const [countRow] = await query(`SELECT COUNT(*) AS total FROM leads l ${where}`, params);
  const rows = await query(
    `SELECT l.*, c.name AS course_name, c.code AS course_code,
            u.name AS assigned_name, s.student_code
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN users u ON u.id = l.assigned_to
     LEFT JOIN students s ON s.id = l.student_id
     ${where}
     ORDER BY l.created_at DESC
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

const exportLeadsCsv = asyncHandler(async (req, res) => {
  const { where, params } = buildLeadFilters(req.query, req.user);
  const rows = await query(
    `SELECT l.lead_code, l.student_name, l.phone, l.email, l.city,
            c.name AS course_name, l.source, l.status, l.priority,
            u.name AS assigned_name, DATE_FORMAT(l.enquiry_date, '%Y-%m-%d') AS enquiry_date, l.notes
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN users u ON u.id = l.assigned_to
     ${where}
     ORDER BY l.created_at DESC
     LIMIT 5000`,
    params
  );

  const csv = toCsv(
    [
      { key: 'lead_code', label: 'Lead ID' },
      { key: 'student_name', label: 'Student Name' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'city', label: 'City' },
      { key: 'course_name', label: 'Interested Course' },
      { key: 'source', label: 'Source' },
      { key: 'status', label: 'Status' },
      { key: 'priority', label: 'Priority' },
      { key: 'assigned_name', label: 'Assigned Telecaller' },
      { key: 'enquiry_date', label: 'Enquiry Date' },
      { key: 'notes', label: 'Notes' },
    ],
    rows
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="educall-leads.csv"');
  return res.status(200).send(csv);
});

const checkDuplicateByPhone = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.query.phone || '');
  if (!phone) return sendSuccess(res, { student: null, leads: [] });

  const students = await query(
    'SELECT id, student_code, full_name, phone, email, city FROM students WHERE phone = ? LIMIT 1',
    [phone]
  );
  const leads = await query(
    `SELECT l.id, l.lead_code, l.student_name, l.status, l.enquiry_date, c.name AS course_name
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     WHERE l.phone = ?
     ORDER BY l.created_at DESC
     LIMIT 5`,
    [phone]
  );

  return sendSuccess(res, { student: students[0] || null, leads });
});

const getLead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT l.*, c.name AS course_name, c.code AS course_code, c.fee AS course_fee,
            u.name AS assigned_name, u.email AS assigned_email,
            s.student_code, s.full_name AS linked_student_name
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN users u ON u.id = l.assigned_to
     LEFT JOIN students s ON s.id = l.student_id
     WHERE l.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw new AppError('Lead not found', 404);
  const lead = rows[0];

  if (req.user.role !== 'admin' && lead.assigned_to !== req.user.id) {
    throw new AppError('You do not have access to this lead.', 403);
  }

  const [calls, followUps, activities] = await Promise.all([
    query(
      `SELECT c.*, u.name AS agent_name
       FROM calls c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.lead_id = ?
       ORDER BY c.started_at DESC
       LIMIT 20`,
      [id]
    ),
    query(
      `SELECT f.*, u.name AS assigned_name
       FROM follow_ups f
       LEFT JOIN users u ON u.id = f.assigned_to
       WHERE f.lead_id = ?
       ORDER BY f.follow_up_date DESC, f.follow_up_time DESC
       LIMIT 20`,
      [id]
    ),
    query(
      `SELECT a.*, u.name AS user_name
       FROM activities a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE a.entity_type = 'lead' AND a.entity_id = ?
       ORDER BY a.created_at DESC
       LIMIT 30`,
      [id]
    ),
  ]);

  return sendSuccess(res, { ...lead, calls, followUps, activities });
});

const createLead = asyncHandler(async (req, res) => {
  const {
    student_name,
    phone,
    email,
    city,
    course_id,
    student_id,
    link_existing_student,
    source,
    status,
    priority,
    assigned_to,
    enquiry_date,
    notes,
  } = req.body;

  const cleanPhone = normalizePhone(phone);
  let resolvedStudentId = student_id || null;

  if (!resolvedStudentId) {
    const existingStudents = await query('SELECT id, full_name FROM students WHERE phone = ? LIMIT 1', [cleanPhone]);
    if (existingStudents.length) {
      if (link_existing_student) {
        resolvedStudentId = existingStudents[0].id;
      } else {
        throw new AppError(
          `A student with phone ${cleanPhone} already exists (${existingStudents[0].full_name}). Link this enquiry to the existing student?`,
          409,
          [{ code: 'DUPLICATE_PHONE', student: existingStudents[0] }]
        );
      }
    }
  }

  const assignedUserId =
    req.user.role === 'admin' ? assigned_to || null : req.user.id;
  const leadCode = generateCode('LD');
  const today = enquiry_date || new Date().toISOString().slice(0, 10);

  const result = await query(
    `INSERT INTO leads
       (lead_code, student_id, student_name, phone, email, city, course_id, source, status, priority, assigned_to, enquiry_date, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      leadCode,
      resolvedStudentId,
      student_name,
      cleanPhone,
      email || null,
      city || null,
      course_id || null,
      source,
      status,
      priority,
      assignedUserId,
      today,
      notes || null,
      req.user.id,
    ]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'lead',
    entityId: result.insertId,
    action: 'created',
    description: `Created lead ${leadCode} for ${student_name} (${source})`,
  });

  const rows = await query(
    `SELECT l.*, c.name AS course_name, u.name AS assigned_name
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN users u ON u.id = l.assigned_to
     WHERE l.id = ?`,
    [result.insertId]
  );
  return sendSuccess(res, rows[0], 'Lead created successfully', 201);
});

const updateLead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existingRows = await query('SELECT * FROM leads WHERE id = ? LIMIT 1', [id]);
  if (!existingRows.length) throw new AppError('Lead not found', 404);
  const existing = existingRows[0];

  if (req.user.role !== 'admin' && existing.assigned_to !== req.user.id) {
    throw new AppError('You do not have permission to update this lead.', 403);
  }

  const {
    student_name,
    phone,
    email,
    city,
    course_id,
    source,
    status,
    priority,
    assigned_to,
    enquiry_date,
    notes,
  } = req.body;

  const cleanPhone = normalizePhone(phone);
  const nextAssigned =
    req.user.role === 'admin'
      ? assigned_to !== undefined
        ? assigned_to
        : existing.assigned_to
      : existing.assigned_to;

  await query(
    `UPDATE leads
     SET student_name = ?, phone = ?, email = ?, city = ?, course_id = ?, source = ?,
         status = ?, priority = ?, assigned_to = ?, enquiry_date = ?, notes = ?
     WHERE id = ?`,
    [
      student_name,
      cleanPhone,
      email || null,
      city || null,
      course_id || null,
      source,
      status,
      priority,
      nextAssigned,
      enquiry_date || existing.enquiry_date,
      notes || null,
      id,
    ]
  );

  const statusNote = existing.status !== status ? ` (status: ${existing.status} → ${status})` : '';
  await logActivity({
    userId: req.user.id,
    entityType: 'lead',
    entityId: id,
    action: 'updated',
    description: `Updated lead ${existing.lead_code}${statusNote}`,
  });

  const rows = await query(
    `SELECT l.*, c.name AS course_name, u.name AS assigned_name
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN users u ON u.id = l.assigned_to
     WHERE l.id = ?`,
    [id]
  );
  return sendSuccess(res, rows[0], 'Lead updated successfully');
});

const deleteLead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT id, lead_code, student_name FROM leads WHERE id = ?', [id]);
  if (!existing.length) throw new AppError('Lead not found', 404);

  await query('DELETE FROM leads WHERE id = ?', [id]);
  await logActivity({
    userId: req.user.id,
    entityType: 'lead',
    entityId: id,
    action: 'deleted',
    description: `Deleted lead ${existing[0].lead_code} (${existing[0].student_name})`,
  });

  return sendSuccess(res, null, 'Lead deleted successfully');
});

const assignLead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { assigned_to } = req.body;

  const leadRows = await query('SELECT id, lead_code FROM leads WHERE id = ?', [id]);
  if (!leadRows.length) throw new AppError('Lead not found', 404);

  let assigneeName = 'Unassigned';
  if (assigned_to !== null) {
    const userRows = await query('SELECT id, name FROM users WHERE id = ? AND status = "active"', [assigned_to]);
    if (!userRows.length) throw new AppError('Assigned user not found or inactive', 404);
    assigneeName = userRows[0].name;
  }

  await query('UPDATE leads SET assigned_to = ? WHERE id = ?', [assigned_to, id]);

  await logActivity({
    userId: req.user.id,
    entityType: 'lead',
    entityId: id,
    action: 'assigned',
    description: `Assigned lead ${leadRows[0].lead_code} to ${assigneeName}`,
  });

  const rows = await query(
    `SELECT l.*, c.name AS course_name, u.name AS assigned_name
     FROM leads l
     LEFT JOIN courses c ON c.id = l.course_id
     LEFT JOIN users u ON u.id = l.assigned_to
     WHERE l.id = ?`,
    [id]
  );
  return sendSuccess(res, rows[0], 'Lead assignment updated');
});

const bulkAssignLeads = asyncHandler(async (req, res) => {
  const { lead_ids, assigned_to } = req.body;
  const userRows = await query('SELECT id, name FROM users WHERE id = ? AND status = "active"', [assigned_to]);
  if (!userRows.length) throw new AppError('Target telecaller not found or inactive', 404);

  const placeholders = lead_ids.map(() => '?').join(',');
  await query(`UPDATE leads SET assigned_to = ? WHERE id IN (${placeholders})`, [assigned_to, ...lead_ids]);

  await logActivity({
    userId: req.user.id,
    entityType: 'lead',
    entityId: assigned_to,
    action: 'bulk_assigned',
    description: `Bulk assigned ${lead_ids.length} lead(s) to ${userRows[0].name}`,
  });

  return sendSuccess(res, { count: lead_ids.length, assigned_to }, `${lead_ids.length} lead(s) assigned to ${userRows[0].name}`);
});

module.exports = {
  listLeads,
  exportLeadsCsv,
  checkDuplicateByPhone,
  getLead,
  createLead,
  updateLead,
  deleteLead,
  assignLead,
  bulkAssignLeads,
};
