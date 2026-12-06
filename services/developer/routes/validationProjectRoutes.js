import express from 'express';
import ValidationProjectController from '../controllers/validationProjectController.js';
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

router.get('/projects/:project_id/summary', developerAuth, ValidationProjectController.getProjectSummary);
router.get('/projects/:project_id/cases', developerAuth, ValidationProjectController.getProjectCases);
router.get('/projects', developerAuth, ValidationProjectController.listProjects);
router.delete('/projects/:project_id', developerAuth, ValidationProjectController.deleteProject);
router.get('/departments/:department_id/pricing', developerAuth, ValidationProjectController.getDepartmentPricing);

export default router;
