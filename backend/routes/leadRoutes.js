const express = require('express');
const leadsController = require('../controllers/leadsController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { leadSchema, assignLeadSchema, bulkAssignSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/export/csv', leadsController.exportLeadsCsv);
router.get('/check-duplicate', leadsController.checkDuplicateByPhone);
router.post('/bulk-assign', authorize('admin'), validate(bulkAssignSchema), leadsController.bulkAssignLeads);
router.get('/', leadsController.listLeads);
router.post('/', validate(leadSchema), leadsController.createLead);
router.get('/:id', leadsController.getLead);
router.put('/:id', validate(leadSchema), leadsController.updateLead);
router.delete('/:id', authorize('admin'), leadsController.deleteLead);
router.patch('/:id/assign', authorize('admin'), validate(assignLeadSchema), leadsController.assignLead);

module.exports = router;
