import express from 'express';
import PhysicianController from '../controllers/physicianController.js';
import SessionController from '../controllers/SessionController.js';
import { validate, updateProfileSchema, changePasswordSchema } from '../../../utils/validators.js';
import authMiddleware from '../../../middleware/authMiddleware.js';
import physicianCaseAssignmentRoutes from './physicianCaseAssignmentRoutes.js';
import walletRoutes from './walletRoutes.js';

const router = express.Router();

// Get profile (protected - physicians only)
router.get('/profile', authMiddleware(['physician']), PhysicianController.getProfile);

// Update profile (protected - physicians only)
router.put('/profile', authMiddleware(['physician']), validate(updateProfileSchema), PhysicianController.updateProfile);

// Change password (protected - physicians only)
router.post('/change-password', authMiddleware(['physician']), validate(changePasswordSchema), PhysicianController.changePassword);

// Get login history (protected - physicians only)
router.get('/login-history', authMiddleware(['physician']), PhysicianController.getLoginHistory);

// Project access routes
router.get('/projects', authMiddleware(['physician']), PhysicianController.listProjects);
router.get('/projects/:project_id/details', authMiddleware(['physician']), PhysicianController.getProjectDetails);
router.get('/projects/slug/:url_slug', authMiddleware(['physician']), PhysicianController.getProjectBySlug);
router.get('/projects/:project_id/cases', authMiddleware(['physician']), PhysicianController.getProjectCases);
router.get('/projects/:project_id/cases/:case_id/details', authMiddleware(['physician']), PhysicianController.getCaseDetails);
router.post('/projects/:project_id/access-request', authMiddleware(['physician']), PhysicianController.requestProjectAccess);
router.get('/projects/:project_id/workspace', authMiddleware(['physician']), PhysicianController.getWorkspaceLink);
router.post('/projects/:project_id/workspace-token', authMiddleware(['physician']), PhysicianController.generateWorkspaceToken);

// Project decline routes
router.post('/projects/:project_id/decline', authMiddleware(['physician']), PhysicianController.declineProject);
router.delete('/projects/:project_id/decline', authMiddleware(['physician']), PhysicianController.revokeDecline);
router.get('/projects/declined', authMiddleware(['physician']), PhysicianController.getDeclinedProjects);

// Case assignment routes
router.use('/', physicianCaseAssignmentRoutes);

// Wallet routes
router.use('/', walletRoutes);

// Session management routes
router.get('/sessions', authMiddleware(['physician']), SessionController.getActiveSessions);
router.delete('/sessions/:sessionId', authMiddleware(['physician']), SessionController.revokeSession);
router.post('/sessions/revoke-others', authMiddleware(['physician']), SessionController.revokeOtherSessions);

export default router;
