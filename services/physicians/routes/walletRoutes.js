import express from 'express';
import WalletController from '../controllers/WalletController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// Get wallet balance (Physician only)
router.get('/wallet', authMiddleware(['physician']), WalletController.getWalletBalance);

// Get transaction history (Physician only)
router.get('/wallet/transactions', authMiddleware(['physician']), WalletController.getTransactionHistory);

export default router;
