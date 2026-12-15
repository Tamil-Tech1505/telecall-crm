const { query } = require('../config/db');

async function logActivity({ userId = null, entityType, entityId, action, description, meta = null, connection = null }) {
  try {
    const sql = `
      INSERT INTO activities (user_id, entity_type, entity_id, action, description, meta_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const params = [
      userId,
      entityType,
      entityId,
      action,
      String(description).slice(0, 500),
      meta ? JSON.stringify(meta) : null,
    ];
    if (connection) {
      await connection.execute(sql, params);
    } else {
      await query(sql, params);
    }
  } catch (err) {
    console.error('[ActivityLogError]', err.message);
  }
}

module.exports = { logActivity };
