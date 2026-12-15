const express = require('express');
const studentsController = require('../controllers/studentsController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { studentSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/', studentsController.listStudents);
router.post('/', validate(studentSchema), studentsController.createStudent);
router.get('/:id', studentsController.getStudent);
router.put('/:id', validate(studentSchema), studentsController.updateStudent);

module.exports = router;
