import express from 'express';
import StaffController from '../controllers/staffController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authMiddleware(['admin']), StaffController.listStaff);
router.get('/:id', authMiddleware(['admin']), StaffController.getStaffDetails);
router.post('/', authMiddleware(['admin']), StaffController.createStaff);
router.put('/:id', authMiddleware(['admin']), StaffController.updateStaff);
router.delete('/:id', authMiddleware(['admin']), StaffController.deleteStaff);
router.put('/:id/role', authMiddleware(['admin']), StaffController.assignRole);
router.get('/:id/permissions', authMiddleware(['admin']), StaffController.getStaffPermissions);

export default router;
