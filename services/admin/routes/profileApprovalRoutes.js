import express from 'express';
import ProfileUpdateController from '../../shared/controllers/ProfileUpdateController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// Admin routes for profile update approval
router.get('/profile-update-requests', authMiddleware(), ProfileUpdateController.adminGetPendingRequests);
router.get('/profile-update-requests/:id', authMiddleware(), ProfileUpdateController.adminGetRequestDetails);
router.post('/profile-update-requests/:id/approve', authMiddleware(), ProfileUpdateController.adminApproveRequest);
router.post('/profile-update-requests/:id/reject', authMiddleware(), ProfileUpdateController.adminRejectRequest);
router.get('/profile-update-statistics', authMiddleware(), ProfileUpdateController.adminGetStatistics);
router.get('/profile-update-statistics/:userType/:userId', authMiddleware(), ProfileUpdateController.adminGetUserStatistics);

export default router;
