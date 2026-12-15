const { query, withTransaction } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { generateCode } = require('../utils/codes');
const { logActivity } = require('../utils/activityLogger');

const listPayments = asyncHandler(async (req, res) => {
  const { method, search } = req.query;
  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('r.created_by = ?');
    params.push(req.user.id);
  }
  if (method) {
    conditions.push('p.payment_method = ?');
    params.push(method);
  }
  if (search) {
    conditions.push('(p.receipt_number LIKE ? OR p.reference_number LIKE ? OR s.full_name LIKE ? OR r.registration_number LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT p.*, r.registration_number, r.net_fee, r.remaining_amount, r.payment_status,
            s.full_name AS student_name, s.phone, c.name AS course_name, u.name AS recorded_by_name
     FROM payments p
     JOIN registrations r ON r.id = p.registration_id
     JOIN students s ON s.id = p.student_id
     JOIN courses c ON c.id = r.course_id
     LEFT JOIN users u ON u.id = p.recorded_by
     ${where}
     ORDER BY p.payment_date DESC, p.created_at DESC
     LIMIT 300`,
    params
  );

  const [totals] = await query(
    `SELECT COALESCE(SUM(p.amount), 0) AS total_collected,
            COUNT(*) AS payment_count
     FROM payments p
     JOIN registrations r ON r.id = p.registration_id
     ${where}`,
    params
  );

  return sendSuccess(res, rows, 'OK', 200, {
    totalCollected: Number(totals?.total_collected || 0),
    paymentCount: Number(totals?.payment_count || 0),
  });
});

const createPayment = asyncHandler(async (req, res) => {
  const { registration_id, amount, payment_type, payment_method, reference_number, payment_date, notes } = req.body;

  const paymentId = await withTransaction(async (conn) => {
    const [regRows] = await conn.execute('SELECT * FROM registrations WHERE id = ? FOR UPDATE', [registration_id]);
    if (!regRows.length) throw new AppError('Registration not found', 404);
    const reg = regRows[0];

    const payAmount = Number(amount);
    const remaining = Number(reg.remaining_amount);
    if (payAmount > remaining + 0.01) {
      throw new AppError(`Payment amount (${payAmount}) exceeds remaining balance (${remaining}).`, 400);
    }

    const receiptNumber = generateCode('RCP');
    const payDate = payment_date || new Date().toISOString().slice(0, 10);

    const [pRes] = await conn.execute(
      `INSERT INTO payments
         (receipt_number, registration_id, student_id, amount, payment_type, payment_method, reference_number, payment_date, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptNumber,
        registration_id,
        reg.student_id,
        payAmount,
        payment_type,
        payment_method,
        reference_number || null,
        payDate,
        notes || null,
        req.user.id,
      ]
    );

    const newPaid = Number(reg.amount_paid) + payAmount;
    const newRemaining = Math.max(Number(reg.net_fee) - newPaid, 0);
    const newPaymentStatus = newRemaining <= 0.009 ? 'Paid' : 'Partial';

    await conn.execute(
      `UPDATE registrations
       SET amount_paid = ?, remaining_amount = ?, payment_status = ?
       WHERE id = ?`,
      [newPaid, newRemaining, newPaymentStatus, registration_id]
    );

    await logActivity({
      userId: req.user.id,
      entityType: 'payment',
      entityId: pRes.insertId,
      action: 'recorded',
      description: `Recorded ${payment_method} payment ${receiptNumber} of ${payAmount} for ${reg.registration_number}`,
      connection: conn,
    });

    return pRes.insertId;
  });

  const rows = await query(
    `SELECT p.*, r.registration_number, r.remaining_amount, r.payment_status, s.full_name AS student_name
     FROM payments p
     JOIN registrations r ON r.id = p.registration_id
     JOIN students s ON s.id = p.student_id
     WHERE p.id = ?`,
    [paymentId]
  );

  return sendSuccess(res, rows[0], 'Payment recorded successfully', 201);
});

module.exports = { listPayments, createPayment };
