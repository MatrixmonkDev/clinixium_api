import express from 'express';
import AdminValidationProjectController from '../controllers/validationProjectController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const adminAuth = authMiddleware(['admin']);

// List projects with status filtering
router.get('/validation-projects', adminAuth, AdminValidationProjectController.listProjects);

// Get project details with all related data
router.get('/validation-projects/:project_id', adminAuth, AdminValidationProjectController.getProjectDetails);

// Get project details by URL slug
router.get('/validation-projects/slug/:url_slug', adminAuth, AdminValidationProjectController.getProjectBySlug);

// Approve pending project
router.put('/validation-projects/:project_id/approve', adminAuth, AdminValidationProjectController.approveProject);

// Reject pending project
router.put('/validation-projects/:project_id/reject', adminAuth, AdminValidationProjectController.rejectProject);

// Archive project
router.put('/validation-projects/:project_id/archive', adminAuth, AdminValidationProjectController.archiveProject);

// Delete project (Super Admin only)
router.delete('/validation-projects/:project_id', adminAuth, AdminValidationProjectController.deleteProject);

export default router;
