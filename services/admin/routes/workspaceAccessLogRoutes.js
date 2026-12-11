import express from 'express';
import WorkspaceAccessLogController from '../controllers/WorkspaceAccessLogController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const adminAuth = authMiddleware(['admin']);

// Get all logs (including host approvals)
router.get('/access-logs', adminAuth, WorkspaceAccessLogController.getAllLogs);

// Get logs for a project
router.get('/validation-projects/:project_id/access-logs', adminAuth, WorkspaceAccessLogController.getProjectLogs);

// Get logs for a user
router.get('/access-logs/:user_type/:user_id', adminAuth, WorkspaceAccessLogController.getUserLogs);

// Get statistics for a project
router.get('/validation-projects/:project_id/access-stats', adminAuth, WorkspaceAccessLogController.getProjectStats);

export default router;
