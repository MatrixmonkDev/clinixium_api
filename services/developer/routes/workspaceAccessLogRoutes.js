import express from 'express';
import WorkspaceAccessLogController from '../controllers/WorkspaceAccessLogController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const developerAuth = authMiddleware(['developer']);

// Get logs for a project
router.get('/projects/:project_id/access-logs', developerAuth, WorkspaceAccessLogController.getProjectLogs);

// Get statistics for a project
router.get('/projects/:project_id/access-stats', developerAuth, WorkspaceAccessLogController.getProjectStats);

export default router;
