const express = require('express');
const reportsController = require('../controllers/reportsController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', reportsController.getReports);
router.get('/export/csv', reportsController.exportReportCsv);

module.exports = router;
