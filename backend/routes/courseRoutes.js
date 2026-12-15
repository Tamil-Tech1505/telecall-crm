const express = require('express');
const coursesController = require('../controllers/coursesController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { courseSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/', coursesController.listCourses);
router.get('/:id', coursesController.getCourse);
router.post('/', authorize('admin'), validate(courseSchema), coursesController.createCourse);
router.put('/:id', authorize('admin'), validate(courseSchema), coursesController.updateCourse);
router.delete('/:id', authorize('admin'), coursesController.deleteCourse);

module.exports = router;
