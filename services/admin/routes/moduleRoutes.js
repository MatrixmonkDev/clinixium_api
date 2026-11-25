import express from 'express';
import ModuleController from '../controllers/moduleController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authMiddleware(['admin']), ModuleController.listModules);
router.get('/:id', authMiddleware(['admin']), ModuleController.getModuleDetails);
router.post('/', authMiddleware(['admin']), ModuleController.createModule);
router.put('/:id', authMiddleware(['admin']), ModuleController.updateModule);
router.delete('/:id', authMiddleware(['admin']), ModuleController.deleteModule);

export default router;
