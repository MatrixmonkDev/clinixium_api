import express from 'express';
import DeveloperController from '../controllers/developerController.js';
import SessionController from '../controllers/SessionController.js';
import { validate, simpleChangePasswordSchema, developerUpdateProfileSchema } from '../../../utils/validators.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

router.get('/profile', authMiddleware(['developer']), DeveloperController.getProfile);
router.put('/profile', authMiddleware(['developer']), validate(developerUpdateProfileSchema), DeveloperController.updateProfile);
router.post('/change-password', authMiddleware(['developer']), validate(simpleChangePasswordSchema), DeveloperController.changePassword);
router.get('/login-history', authMiddleware(['developer']), DeveloperController.getLoginHistory);

// Session management routes
router.get('/sessions', authMiddleware(['developer']), SessionController.getActiveSessions);
router.delete('/sessions/:sessionId', authMiddleware(['developer']), SessionController.revokeSession);
router.post('/sessions/revoke-others', authMiddleware(['developer']), SessionController.revokeOtherSessions);

export default router;
