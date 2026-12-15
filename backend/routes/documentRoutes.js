const express = require('express');
const documentsController = require('../controllers/documentsController');
const { authenticate } = require('../middleware/auth');
const { uploadDocument } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);
router.get('/', documentsController.listDocuments);
router.post('/', uploadDocument.single('file'), documentsController.uploadDoc);
router.get('/:id/download', documentsController.downloadDoc);
router.delete('/:id', documentsController.deleteDoc);

module.exports = router;
