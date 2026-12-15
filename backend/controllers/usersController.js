const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');

const listUsers = asyncHandler(async (req, res) => {
  const { role, status, search } = req.query;
  const conditions = [];
  const params = [];

  if (role && ['admin', 'telecaller'].includes(role)) {
    conditions.push('u.role = ?');
    params.push(role);
  }
  if (status && ['active', 'inactive'].includes(status)) {
    conditions.push('u.status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const users = await query(
    `SELECT u.id, u.name, u.email, u.role, u.phone, u.status, u.avatar_url, u.last_login_at, u.created_at,
            (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id) AS assigned_leads,
            (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.id AND l.status = 'Registered') AS registered_leads,
            (SELECT COUNT(*) FROM calls c WHERE c.user_id = u.id) AS total_calls,
            (SELECT COUNT(*) FROM follow_ups f WHERE f.assigned_to = u.id AND f.status = 'Pending') AS pending_followups
     FROM users u
     ${where}
     ORDER BY u.created_at DESC`,
    params
  );

  return sendSuccess(res, users);
});

const listTelecallers = asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT id, name, email, role, phone, status
     FROM users
     WHERE status = 'active'
     ORDER BY role DESC, name ASC`
  );
  return sendSuccess(res, rows);
});

const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, status } = req.body;
  const existing = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [email.toLowerCase()]);
  if (existing.length) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await query(
    `INSERT INTO users (name, email, password_hash, role, phone, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name, email.toLowerCase(), passwordHash, role, phone || null, status]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'user',
    entityId: result.insertId,
    action: 'created',
    description: `Created ${role} user ${name}`,
  });

  const rows = await query(
    'SELECT id, name, email, role, phone, status, created_at FROM users WHERE id = ?',
    [result.insertId]
  );
  return sendSuccess(res, rows[0], 'User created successfully', 201);
});

const updateUser = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await query('SELECT id, name, email, role, phone, status FROM users WHERE id = ?', [id]);
  if (!existing.length) {
    throw new AppError('User not found', 404);
  }

  const updates = [];
  const params = [];
  const { name, email, password, role, phone, status } = req.body;

  if (name !== undefined) {
    updates.push('name = ?');
    params.push(name);
  }
  if (email !== undefined) {
    updates.push('email = ?');
    params.push(email.toLowerCase());
  }
  if (password) {
    const hash = await bcrypt.hash(password, 12);
    updates.push('password_hash = ?');
    params.push(hash);
  }
  if (role !== undefined) {
    updates.push('role = ?');
    params.push(role);
  }
  if (phone !== undefined) {
    updates.push('phone = ?');
    params.push(phone || null);
  }
  if (status !== undefined) {
    if (id === req.user.id && status === 'inactive') {
      throw new AppError('You cannot deactivate your own account.', 400);
    }
    updates.push('status = ?');
    params.push(status);
  }

  if (!updates.length) {
    return sendSuccess(res, existing[0], 'No changes provided');
  }

  params.push(id);
  await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

  await logActivity({
    userId: req.user.id,
    entityType: 'user',
    entityId: id,
    action: 'updated',
    description: `Updated user ${name || existing[0].name}`,
  });

  const rows = await query(
    'SELECT id, name, email, role, phone, status, last_login_at, created_at FROM users WHERE id = ?',
    [id]
  );
  return sendSuccess(res, rows[0], 'User updated successfully');
});

module.exports = { listUsers, listTelecallers, createUser, updateUser };
