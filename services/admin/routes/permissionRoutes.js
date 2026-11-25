import express from 'express';
import PermissionController from '../controllers/permissionController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authMiddleware(['admin']), PermissionController.listPermissions);
router.get('/:id', authMiddleware(['admin']), PermissionController.getPermissionDetails);
router.post('/', authMiddleware(['admin']), PermissionController.createPermission);
router.put('/:id', authMiddleware(['admin']), PermissionController.updatePermission);
router.delete('/:id', authMiddleware(['admin']), PermissionController.deletePermission);

export default router;
