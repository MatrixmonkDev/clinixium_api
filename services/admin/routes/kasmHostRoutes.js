import express from 'express';
import KasmHostController from '../controllers/KasmHostController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const adminAuth = authMiddleware(['admin']);

// List Kasm hosts
router.get('/kasm-hosts', adminAuth, KasmHostController.listHosts);

// Get single host
router.get('/kasm-hosts/:host_id', adminAuth, KasmHostController.getHost);

// Approve/reject/disable host
router.put('/kasm-hosts/:host_id/approve', adminAuth, KasmHostController.updateHostStatus);

// Get hosts for a developer
router.get('/developers/:developer_id/kasm-hosts', adminAuth, KasmHostController.getDeveloperHosts);

export default router;
