import express from 'express';
import PayoutController from '../controllers/PayoutController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// Request payout (Physician only) - payout for completed project
router.post('/projects/:project_id/request-payout', authMiddleware(['physician']), PayoutController.requestPayout);

// Approve payout (Admin/Developer)
router.put('/payouts/:id/approve', authMiddleware(['admin', 'developer']), PayoutController.approvePayout);

// Get all payouts (Admin/Developer)
router.get('/payouts', authMiddleware(['admin', 'developer']), PayoutController.getPayouts);

// Get payout stats (Admin/Developer)
router.get('/payouts/stats', authMiddleware(['admin', 'developer']), PayoutController.getPayoutStats);

// Get physician's payouts (Physician only)
router.get('/physicians/payouts', authMiddleware(['physician']), PayoutController.getPhysicianPayouts);

// Get physician's payout stats (Physician only)
router.get('/physicians/payouts/stats', authMiddleware(['physician']), PayoutController.getPhysicianPayoutStats);

// Complete project and auto-payout (Admin/Developer)
router.post('/projects/:project_id/physicians/:physician_id/complete-and-payout', authMiddleware(['admin', 'developer']), PayoutController.completeProjectAndPayout);

export default router;
