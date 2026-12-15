const { query, withTransaction } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { generateCode, normalizePhone } = require('../utils/codes');
const { logActivity } = require('../utils/activityLogger');

const listPublicCourses = asyncHandler(async (_req, res) => {
  const rows = await query(
    `SELECT id, name, code, description, duration, fee, mode
     FROM courses
     WHERE status = 'active'
     ORDER BY name ASC`
  );
  return sendSuccess(res, rows);
});

const submitPublicRegistration = asyncHandler(async (req, res) => {
  const {
    full_name,
    phone,
    email,
    dob,
    gender,
    city,
    state,
    pin_code,
    address,
    qualification,
    institution_name,
    year_of_passing,
    course_id,
    batch,
    notes,
  } = req.body;

  if (!full_name || String(full_name).trim().length < 2) {
    throw new AppError('Full name is required.', 400);
  }
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone || cleanPhone.length < 7) {
    throw new AppError('A valid phone number is required.', 400);
  }
  const courseId = Number(course_id);
  if (!courseId) {
    throw new AppError('Please select a course.', 400);
  }

  const created = await withTransaction(async (conn) => {
    const [courseRows] = await conn.execute(
      "SELECT id, name, duration, fee FROM courses WHERE id = ? AND status = 'active' LIMIT 1",
      [courseId]
    );
    if (!courseRows.length) {
      throw new AppError('Selected course is not available.', 404);
    }
    const course = courseRows[0];

    // Match or create student record
    let studentId = null;
    const [existingSt] = await conn.execute('SELECT id FROM students WHERE phone = ? LIMIT 1', [cleanPhone]);
    if (existingSt.length) {
      studentId = existingSt[0].id;
    } else {
      const [stRes] = await conn.execute(
        `INSERT INTO students
           (student_code, full_name, dob, gender, phone, email, address, city, state, pin_code, qualification, institution_name, year_of_passing, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateCode('ST'),
          String(full_name).trim(),
          dob || null,
          gender || null,
          cleanPhone,
          email || null,
          address || null,
          city || null,
          state || null,
          pin_code || null,
          qualification || null,
          institution_name || null,
          year_of_passing ? Number(year_of_passing) : null,
          notes || null,
        ]
      );
      studentId = stRes.insertId;
    }

    // Create linked lead entry directly in CRM
    const leadCode = generateCode('LD');
    const [leadRes] = await conn.execute(
      `INSERT INTO leads
         (lead_code, student_id, student_name, phone, email, city, course_id, source, status, priority, enquiry_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Website', 'Registered', 'High', CURDATE(), ?)`,
      [
        leadCode,
        studentId,
        String(full_name).trim(),
        cleanPhone,
        email || null,
        city || null,
        course.id,
        notes || `Direct online registration for ${course.name}`,
      ]
    );

    // Create registration record directly in CRM
    const regNumber = generateCode('REG');
    const courseFee = Number(course.fee);
    const [regRes] = await conn.execute(
      `INSERT INTO registrations
         (registration_number, student_id, lead_id, course_id, batch, course_duration, registration_date, course_fee, discount, net_fee, amount_paid, remaining_amount, payment_status, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, CURDATE(), ?, 0, ?, 0, ?, 'Unpaid', 'Submitted', ?)`,
      [
        regNumber,
        studentId,
        leadRes.insertId,
        course.id,
        batch || null,
        course.duration,
        courseFee,
        courseFee,
        courseFee,
        notes || 'Submitted directly via public student registration portal',
      ]
    );

    await logActivity({
      userId: null,
      entityType: 'registration',
      entityId: regRes.insertId,
      action: 'self_registered',
      description: `Direct online registration ${regNumber} submitted by ${String(full_name).trim()} for ${course.name}`,
      connection: conn,
    });

    return {
      registration_number: regNumber,
      lead_code: leadCode,
      course_name: course.name,
      course_fee: courseFee,
      status: 'Submitted',
    };
  });

  return sendSuccess(res, created, 'Registration submitted successfully! Our admissions team will contact you shortly.', 201);
});

module.exports = { listPublicCourses, submitPublicRegistration };
