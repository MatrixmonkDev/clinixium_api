import express from 'express';
import StripeWebhookController from '../controllers/stripeWebhookController.js';

const router = express.Router();

// Stripe webhook endpoint with raw body parser for signature verification
// Note: This route is mounted BEFORE the global body parser in server.js
router.post('/stripe', express.raw({ type: 'application/json' }), StripeWebhookController.handle);

export default router;
