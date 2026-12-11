import express from 'express';
import ProjectPhysicianController from '../controllers/ProjectPhysicianController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();
const adminAuth = authMiddleware(['admin']);

// List physicians for a project
router.get('/validation-projects/:project_id/physicians', adminAuth, ProjectPhysicianController.listProjectPhysicians);

// Approve physician request
router.put('/validation-projects/:project_id/physicians/:physicianId/approve', adminAuth, ProjectPhysicianController.approvePhysician);

// Reject physician request
router.put('/validation-projects/:project_id/physicians/:physicianId/reject', adminAuth, ProjectPhysicianController.rejectPhysician);

// Revoke physician access
router.put('/validation-projects/:project_id/physicians/:physicianId/revoke', adminAuth, ProjectPhysicianController.revokePhysician);

export default router;
