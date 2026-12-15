const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');
const { env } = require('../config/env');
const { sendSuccess, AppError, asyncHandler } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');

const listDocuments = asyncHandler(async (req, res) => {
  const { student_id, registration_id, doc_type } = req.query;
  const conditions = [];
  const params = [];

  if (student_id) {
    conditions.push('d.student_id = ?');
    params.push(Number(student_id));
  }
  if (registration_id) {
    conditions.push('d.registration_id = ?');
    params.push(Number(registration_id));
  }
  if (doc_type) {
    conditions.push('d.doc_type = ?');
    params.push(doc_type);
  }
  if (req.user.role !== 'admin') {
    conditions.push('(d.uploaded_by = ? OR r.created_by = ?)');
    params.push(req.user.id, req.user.id);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT d.id, d.student_id, d.registration_id, d.doc_type, d.original_name, d.mime_type, d.file_size, d.created_at,
            s.full_name AS student_name, s.student_code, r.registration_number, u.name AS uploaded_by_name
     FROM documents d
     JOIN students s ON s.id = d.student_id
     LEFT JOIN registrations r ON r.id = d.registration_id
     LEFT JOIN users u ON u.id = d.uploaded_by
     ${where}
     ORDER BY d.created_at DESC
     LIMIT 200`,
    params
  );

  return sendSuccess(res, rows);
});

const uploadDoc = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Please attach a file (JPG, PNG, WEBP, or PDF).', 400);
  const studentId = Number(req.body.student_id);
  const registrationId = req.body.registration_id ? Number(req.body.registration_id) : null;
  const docType = ['photo', 'id_proof', 'certificate', 'other'].includes(req.body.doc_type)
    ? req.body.doc_type
    : 'other';

  if (!studentId) {
    fs.unlink(req.file.path, () => {});
    throw new AppError('student_id is required', 400);
  }

  const student = await query('SELECT id, full_name FROM students WHERE id = ? LIMIT 1', [studentId]);
  if (!student.length) {
    fs.unlink(req.file.path, () => {});
    throw new AppError('Student not found', 404);
  }

  const result = await query(
    `INSERT INTO documents (student_id, registration_id, doc_type, original_name, stored_name, mime_type, file_size, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      studentId,
      registrationId,
      docType,
      path.basename(req.file.originalname).slice(0, 255),
      req.file.filename,
      req.file.mimetype,
      req.file.size,
      req.user.id,
    ]
  );

  await logActivity({
    userId: req.user.id,
    entityType: 'document',
    entityId: result.insertId,
    action: 'uploaded',
    description: `Uploaded ${docType} for ${student[0].full_name}`,
  });

  const rows = await query(
    'SELECT id, student_id, registration_id, doc_type, original_name, mime_type, file_size, created_at FROM documents WHERE id = ?',
    [result.insertId]
  );
  return sendSuccess(res, rows[0], 'Document uploaded successfully', 201);
});

const downloadDoc = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT d.*, r.created_by AS reg_owner
     FROM documents d
     LEFT JOIN registrations r ON r.id = d.registration_id
     WHERE d.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw new AppError('Document not found', 404);
  const doc = rows[0];

  if (req.user.role !== 'admin' && doc.uploaded_by !== req.user.id && doc.reg_owner !== req.user.id) {
    throw new AppError('You do not have permission to access this document.', 403);
  }

  const resolvedPath = path.resolve(env.upload.dir, path.basename(doc.stored_name));
  if (!resolvedPath.startsWith(env.upload.dir) || !fs.existsSync(resolvedPath)) {
    throw new AppError('Document file not found on disk.', 404);
  }

  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.original_name)}"`);
  return res.sendFile(resolvedPath);
});

const deleteDoc = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query('SELECT * FROM documents WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) throw new AppError('Document not found', 404);
  const doc = rows[0];

  if (req.user.role !== 'admin' && doc.uploaded_by !== req.user.id) {
    throw new AppError('You do not have permission to delete this document.', 403);
  }

  await query('DELETE FROM documents WHERE id = ?', [id]);
  const resolvedPath = path.resolve(env.upload.dir, path.basename(doc.stored_name));
  if (resolvedPath.startsWith(env.upload.dir) && fs.existsSync(resolvedPath)) {
    fs.unlink(resolvedPath, () => {});
  }

  return sendSuccess(res, null, 'Document deleted successfully');
});

module.exports = { listDocuments, uploadDoc, downloadDoc, deleteDoc };
