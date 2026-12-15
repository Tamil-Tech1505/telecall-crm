const { query, withTransaction } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { generateCode, normalizePhone } = require('../utils/codes');
const { logActivity } = require('../utils/activityLogger');

const listRegistrations = asyncHandler(async (req, res) => {
  const { status, payment_status, course_id, search } = req.query;
  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('r.created_by = ?');
    params.push(req.user.id);
  }
  if (status) {
    conditions.push('r.status = ?');
    params.push(status);
  }
  if (payment_status) {
    conditions.push('r.payment_status = ?');
    params.push(payment_status);
  }
  if (course_id) {
    conditions.push('r.course_id = ?');
    params.push(Number(course_id));
  }
  if (search) {
    conditions.push('(r.registration_number LIKE ? OR s.full_name LIKE ? OR s.phone LIKE ? OR c.name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT r.*, s.full_name AS student_name, s.phone, s.email, s.student_code,
            c.name AS course_name, c.code AS course_code, u.name AS created_by_name
     FROM registrations r
     JOIN students s ON s.id = r.student_id
     JOIN courses c ON c.id = r.course_id
     LEFT JOIN users u ON u.id = r.created_by
     ${where}
     ORDER BY r.created_at DESC
     LIMIT 200`,
    params
  );

  return sendSuccess(res, rows);
});

const getRegistration = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT r.*, s.full_name AS student_name, s.dob, s.gender, s.phone, s.email, s.address,
            s.city, s.state, s.pin_code, s.qualification, s.institution_name, s.year_of_passing,
            s.student_code, c.name AS course_name, c.code AS course_code, c.mode AS course_mode,
            u.name AS created_by_name
     FROM registrations r
     JOIN students s ON s.id = r.student_id
     JOIN courses c ON c.id = r.course_id
     LEFT JOIN users u ON u.id = r.created_by
     WHERE r.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw new AppError('Registration not found', 404);
  if (req.user.role !== 'admin' && rows[0].created_by !== req.user.id) {
    throw new AppError('You do not have access to this registration.', 403);
  }

  const [documents, payments] = await Promise.all([
    query(
      'SELECT id, doc_type, original_name, mime_type, file_size, created_at FROM documents WHERE registration_id = ? OR student_id = ? ORDER BY created_at DESC',
      [id, rows[0].student_id]
    ),
    query('SELECT * FROM payments WHERE registration_id = ? ORDER BY payment_date DESC, created_at DESC', [id]),
  ]);

  return sendSuccess(res, { ...rows[0], documents, payments });
});

const createRegistration = asyncHandler(async (req, res) => {
  const data = req.body;

  const createdId = await withTransaction(async (conn) => {
    const [courseRows] = await conn.execute('SELECT * FROM courses WHERE id = ? LIMIT 1', [data.course_id]);
    if (!courseRows.length) throw new AppError('Selected course not found', 404);
    const course = courseRows[0];

    let studentId = data.student_id || null;
    if (!studentId) {
      if (!data.student) {
        throw new AppError('Provide either student_id or student details.', 400);
      }
      const cleanPhone = normalizePhone(data.student.phone);
      const [existingSt] = await conn.execute('SELECT id FROM students WHERE phone = ? LIMIT 1', [cleanPhone]);
      if (existingSt.length) {
        studentId = existingSt[0].id;
      } else {
        const stCode = generateCode('ST');
        const [stRes] = await conn.execute(
          `INSERT INTO students
             (student_code, full_name, dob, gender, phone, email, address, city, state, pin_code, qualification, institution_name, year_of_passing, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            stCode,
            data.student.full_name,
            data.student.dob || null,
            data.student.gender || null,
            cleanPhone,
            data.student.email || null,
            data.student.address || null,
            data.student.city || null,
            data.student.state || null,
            data.student.pin_code || null,
            data.student.qualification || null,
            data.student.institution_name || null,
            data.student.year_of_passing ? Number(data.student.year_of_passing) : null,
            data.student.notes || null,
            req.user.id,
          ]
        );
        studentId = stRes.insertId;
      }
    }

    const courseFee = data.course_fee !== undefined ? Number(data.course_fee) : Number(course.fee);
    const discount = Math.min(Number(data.discount || 0), courseFee);
    const netFee = Math.max(courseFee - discount, 0);
    const initialPayment = Math.min(Number(data.initial_payment || 0), netFee);
    const remainingAmount = Math.max(netFee - initialPayment, 0);
    const paymentStatus = initialPayment <= 0 ? 'Unpaid' : remainingAmount <= 0 ? 'Paid' : 'Partial';
    const regNumber = generateCode('REG');
    const regDate = data.registration_date || new Date().toISOString().slice(0, 10);

    // Telecallers can create Draft or Submitted; only Admin can set Verified/Approved/Rejected directly
    let regStatus = data.status || 'Draft';
    if (req.user.role !== 'admin' && ['Verified', 'Approved', 'Rejected'].includes(regStatus)) {
      regStatus = 'Submitted';
    }

    const [regRes] = await conn.execute(
      `INSERT INTO registrations
         (registration_number, student_id, lead_id, course_id, batch, course_duration, registration_date, course_fee, discount, net_fee, amount_paid, remaining_amount, payment_status, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        regNumber,
        studentId,
        data.lead_id || null,
        data.course_id,
        data.batch || null,
        data.course_duration || course.duration,
        regDate,
        courseFee,
        discount,
        netFee,
        initialPayment,
        remainingAmount,
        paymentStatus,
        regStatus,
        data.notes || null,
        req.user.id,
      ]
    );

    if (initialPayment > 0) {
      const receiptNumber = generateCode('RCP');
      await conn.execute(
        `INSERT INTO payments
           (receipt_number, registration_id, student_id, amount, payment_type, payment_method, reference_number, payment_date, notes, recorded_by)
         VALUES (?, ?, ?, ?, 'registration_fee', ?, ?, ?, 'Initial registration payment', ?)`,
        [
          receiptNumber,
          regRes.insertId,
          studentId,
          initialPayment,
          data.payment_method || 'UPI',
          data.payment_reference || null,
          regDate,
          req.user.id,
        ]
      );
    }

    if (data.lead_id) {
      await conn.execute(
        "UPDATE leads SET status = 'Registered', student_id = ? WHERE id = ?",
        [studentId, data.lead_id]
      );
      await logActivity({
        userId: req.user.id,
        entityType: 'lead',
        entityId: data.lead_id,
        action: 'registered',
        description: `Converted lead to registration ${regNumber}`,
        connection: conn,
      });
    }

    await logActivity({
      userId: req.user.id,
      entityType: 'registration',
      entityId: regRes.insertId,
      action: 'created',
      description: `Created registration ${regNumber} (${regStatus})`,
      connection: conn,
    });

    return regRes.insertId;
  });

  const rows = await query(
    `SELECT r.*, s.full_name AS student_name, c.name AS course_name
     FROM registrations r
     JOIN students s ON s.id = r.student_id
     JOIN courses c ON c.id = r.course_id
     WHERE r.id = ?`,
    [createdId]
  );

  return sendSuccess(res, rows[0], 'Registration saved successfully', 201);
});

const updateRegistration = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existingRows = await query('SELECT * FROM registrations WHERE id = ? LIMIT 1', [id]);
  if (!existingRows.length) throw new AppError('Registration not found', 404);
  const existing = existingRows[0];

  if (req.user.role !== 'admin' && existing.created_by !== req.user.id) {
    throw new AppError('You do not have permission to update this registration.', 403);
  }

  const data = req.body;
  if (
    req.user.role !== 'admin' &&
    data.status &&
    ['Verified', 'Approved', 'Rejected'].includes(data.status) &&
    data.status !== existing.status
  ) {
    throw new AppError('Only administrators can verify, approve, or reject registrations.', 403);
  }

  const courseFee = data.course_fee !== undefined ? Number(data.course_fee) : Number(existing.course_fee);
  const discount = data.discount !== undefined ? Math.min(Number(data.discount), courseFee) : Number(existing.discount);
  const netFee = Math.max(courseFee - discount, 0);
  const amountPaid = Number(existing.amount_paid);
  const remainingAmount = Math.max(netFee - amountPaid, 0);
  const paymentStatus = amountPaid <= 0 ? 'Unpaid' : remainingAmount <= 0 ? 'Paid' : 'Partial';

  await query(
    `UPDATE registrations
     SET course_id = ?, batch = ?, course_duration = ?, registration_date = ?,
         course_fee = ?, discount = ?, net_fee = ?, remaining_amount = ?, payment_status = ?, status = ?, notes = ?
     WHERE id = ?`,
    [
      data.course_id || existing.course_id,
      data.batch !== undefined ? data.batch || null : existing.batch,
      data.course_duration !== undefined ? data.course_duration || null : existing.course_duration,
      data.registration_date || existing.registration_date,
      courseFee,
      discount,
      netFee,
      remainingAmount,
      paymentStatus,
      data.status || existing.status,
      data.notes !== undefined ? data.notes || null : existing.notes,
      id,
    ]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'registration',
    entityId: id,
    action: 'updated',
    description: `Updated registration ${existing.registration_number} (${data.status || existing.status})`,
  });

  const rows = await query(
    `SELECT r.*, s.full_name AS student_name, c.name AS course_name
     FROM registrations r
     JOIN students s ON s.id = r.student_id
     JOIN courses c ON c.id = r.course_id
     WHERE r.id = ?`,
    [id]
  );
  return sendSuccess(res, rows[0], 'Registration updated successfully');
});

module.exports = { listRegistrations, getRegistration, createRegistration, updateRegistration };
