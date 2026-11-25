import express from 'express';
import RoleController from '../controllers/roleController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authMiddleware(['admin']), RoleController.listRoles);
router.get('/:id', authMiddleware(['admin']), RoleController.getRoleDetails);
router.post('/', authMiddleware(['admin']), RoleController.createRole);
router.put('/:id', authMiddleware(['admin']), RoleController.updateRole);
router.delete('/:id', authMiddleware(['admin']), RoleController.deleteRole);
router.post('/:id/duplicate', authMiddleware(['admin']), RoleController.duplicateRole);
router.put('/:id/permissions', authMiddleware(['admin']), RoleController.updateRolePermissions);

export default router;
