const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { env } = require('../config/env');
const { AppError } = require('../utils/response');

const RECORDINGS_DIR = path.join(env.upload.dir, 'recordings');

if (!fs.existsSync(env.upload.dir)) {
  fs.mkdirSync(env.upload.dir, { recursive: true });
}
if (!fs.existsSync(RECORDINGS_DIR)) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, env.upload.dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const uniqueName = `${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
    return cb(new AppError('Only JPG, PNG, WEBP, and PDF files are allowed.', 400));
  }
  cb(null, true);
}

const uploadDocument = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.upload.maxBytes,
    files: 1,
  },
});

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
]);

const ALLOWED_AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.webm', '.ogg', '.m4a', '.mp4', '.aac']);

const recordingStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, RECORDINGS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_AUDIO_EXTENSIONS.has(ext) ? ext : '.webm';
    cb(null, `call-${crypto.randomUUID()}${safeExt}`);
  },
});

function audioFileFilter(_req, file, cb) {
  const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_AUDIO_MIME_TYPES.has(baseMime) || !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
    return cb(new AppError('Only audio files (MP3, WAV, WEBM, OGG, M4A, MP4, AAC) are allowed.', 400));
  }
  cb(null, true);
}

const uploadRecording = multer({
  storage: recordingStorage,
  fileFilter: audioFileFilter,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max per call recording
    files: 1,
  },
});

module.exports = { uploadDocument, uploadRecording, ALLOWED_MIME_TYPES, RECORDINGS_DIR };
