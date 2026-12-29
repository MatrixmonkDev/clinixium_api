import express from 'express';
import ValidationProjectController from '../controllers/validationProjectController.js';
import ProjectThumbnailController from '../controllers/ProjectThumbnailController.js';
import AdminCaseAssignmentController from '../../admin/controllers/AdminCaseAssignmentController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const developerAuth = authMiddleware(['developer']);

router.post('/projects/step1-setup', developerAuth, ValidationProjectController.saveStep1Setup);
router.post('/projects/calculate-volume-metrics', developerAuth, ValidationProjectController.calculateVolumeMetrics);
router.post('/projects/step2-workforce', developerAuth, ValidationProjectController.saveStep2Workforce);
router.post('/projects/step3-tools', developerAuth, ValidationProjectController.saveStep3Tools);
router.post('/projects/step4-budget', developerAuth, ValidationProjectController.saveStep4Budget);
router.post('/projects/step4-publish', developerAuth, ValidationProjectController.publishProject);
router.post('/projects/publish', developerAuth, ValidationProjectController.publishProject);

// Kasm workspace rotation route (for published projects only)
router.put('/validation-projects/:project_id/workspace-link', developerAuth, ValidationProjectController.rotateWorkspaceLink);

// Project thumbnail upload
router.post('/projects/upload-thumbnail', developerAuth, ProjectThumbnailController.handleUpload, ProjectThumbnailController.uploadThumbnail);

router.get('/projects/:project_id/summary', developerAuth, ValidationProjectController.getProjectSummary);
router.get('/projects/:project_id/cases', developerAuth, ValidationProjectController.getProjectCases);
router.get('/projects/slug/:url_slug', developerAuth, ValidationProjectController.getProjectBySlug);
router.get('/projects', developerAuth, ValidationProjectController.listProjects);
router.delete('/projects/:project_id', developerAuth, ValidationProjectController.deleteProject);
router.get('/departments/:department_id/pricing', developerAuth, ValidationProjectController.getDepartmentPricing);

// Get comprehensive project data with cases, assignments, and form submissions (Developer only)
router.get('/validation-projects/:project_id/comprehensive-data', developerAuth, ValidationProjectController.getProjectComprehensiveData);

// Get physician completion status for a project (Developer only)
router.get('/validation-projects/:project_id/physicians/:physicianId/completion-status', developerAuth, AdminCaseAssignmentController.getPhysicianCompletionStatus);

// Generate PDF report for physician project (Developer only)
router.get('/validation-projects/:project_id/physicians/:physicianId/report/pdf', developerAuth, AdminCaseAssignmentController.generatePhysicianReport);

export default router;
