import express from 'express';
import ProjectPhysicianController from '../controllers/ProjectPhysicianController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const developerAuth = authMiddleware(['developer']);

// List physicians for a project
router.get('/projects/:project_id/physicians', developerAuth, ProjectPhysicianController.listProjectPhysicians);

// Approve physician request
router.put('/projects/:project_id/physicians/:physicianId/approve', developerAuth, ProjectPhysicianController.approvePhysician);

// Reject physician request
router.put('/projects/:project_id/physicians/:physicianId/reject', developerAuth, ProjectPhysicianController.rejectPhysician);

// Revoke physician access
router.put('/projects/:project_id/physicians/:physicianId/revoke', developerAuth, ProjectPhysicianController.revokePhysician);

export default router;
