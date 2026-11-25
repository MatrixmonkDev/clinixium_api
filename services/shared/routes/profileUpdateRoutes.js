import express from 'express';
import ProfileUpdateController from '../controllers/ProfileUpdateController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// User routes (for Physicians and Developers)
router.post('/profile/update-request', authMiddleware(), ProfileUpdateController.submitUpdateRequest);
router.post('/profile/document-update-request', authMiddleware(), ProfileUpdateController.submitDocumentUpdateRequest);
router.get('/profile/update-requests', authMiddleware(), ProfileUpdateController.getPendingRequests);
router.get('/profile/test', ProfileUpdateController.getTestResponse);
router.get('/profile/change-history', authMiddleware(), ProfileUpdateController.getChangeHistory);
router.delete('/profile/update-request/:id', authMiddleware(), ProfileUpdateController.cancelRequest);

export default router;
