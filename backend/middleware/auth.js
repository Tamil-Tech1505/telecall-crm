const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/env');
const { query } = require('../config/db');
const { sendError } = require('../utils/response');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return sendError(res, 'Authentication required', 401);
    }

    const payload = jwt.verify(token, getJwtSecret());
    const rows = await query(
      'SELECT id, name, email, role, phone, status, avatar_url FROM users WHERE id = ? LIMIT 1',
      [payload.sub]
    );
    const user = rows[0];
    if (!user) {
      return sendError(res, 'User account not found', 401);
    }
    if (user.status !== 'active') {
      return sendError(res, 'User account is inactive', 403);
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return sendError(res, 'Session expired. Please sign in again.', 401);
    }
    return sendError(res, 'Invalid authentication token', 401);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Authentication required', 401);
    }
    if (!roles.includes(req.user.role)) {
      return sendError(res, 'You do not have permission to perform this action', 403);
    }
    next();
  };
}

module.exports = { authenticate, authorize };
