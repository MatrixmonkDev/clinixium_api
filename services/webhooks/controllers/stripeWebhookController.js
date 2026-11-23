import StripeService from '../../stripeService.js';

class StripeWebhookController {
  /**
   * Handle Stripe webhook events
   */
  static async handle(req, res, next) {
    try {
      const sig = req.headers['stripe-signature'];
      const payload = req.body; // This is now raw string because of express.raw() middleware

      // Verify webhook signature
      const event = StripeService.verifyWebhookSignature(payload, sig);

      // Handle the event
      await StripeService.handleWebhook(event);

      res.status(200).json({
        success: true,
        message: 'Webhook received successfully',
      });
    } catch (error) {
      console.error('Webhook error:', error);
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  }
}

export default StripeWebhookController;
