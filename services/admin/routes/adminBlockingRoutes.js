import express from 'express';
import AdminBlockingController from '../controllers/adminBlockingController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// Get all blocking configurations
router.get('/blocking-config', authMiddleware(['admin']), AdminBlockingController.getBlockingConfigs);

// Get current effective blocking configuration (from cache)
router.get('/blocking-config/current', authMiddleware(['admin']), AdminBlockingController.getCurrentBlockingConfig);

// Get specific blocking configuration
router.get('/blocking-config/:level', authMiddleware(['admin']), AdminBlockingController.getBlockingConfig);

// Create new blocking configuration
router.post('/blocking-config', authMiddleware(['admin']), AdminBlockingController.createBlockingConfig);

// Update blocking configuration
router.put('/blocking-config/:level', authMiddleware(['admin']), AdminBlockingController.updateBlockingConfig);

// Delete blocking configuration
router.delete('/blocking-config/:level', authMiddleware(['admin']), AdminBlockingController.deleteBlockingConfig);

export default router;
