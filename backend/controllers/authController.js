const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const { env, getJwtSecret } = require('../config/env');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const rows = await query(
    'SELECT id, name, email, password_hash, role, phone, status, avatar_url FROM users WHERE email = ? LIMIT 1',
    [email.toLowerCase()]
  );

  const user = rows[0];
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }
  if (user.status !== 'active') {
    throw new AppError('Your account is inactive. Contact an administrator.', 403);
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw new AppError('Invalid email or password', 401);
  }

  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

  const token = jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    getJwtSecret(),
    { expiresIn: env.jwt.expiresIn }
  );

  await logActivity({
    userId: user.id,
    entityType: 'auth',
    entityId: user.id,
    action: 'login',
    description: `${user.name} signed in (${user.role})`,
  });

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    status: user.status,
    avatar_url: user.avatar_url,
  };

  return sendSuccess(res, { token, user: safeUser }, 'Login successful');
});

const logout = asyncHandler(async (req, res) => {
  if (req.user) {
    await logActivity({
      userId: req.user.id,
      entityType: 'auth',
      entityId: req.user.id,
      action: 'logout',
      description: `${req.user.name} signed out`,
    });
  }
  return sendSuccess(res, null, 'Logged out successfully');
});

const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: req.user });
});

module.exports = { login, logout, me };
