import Stripe from 'stripe';
import pool from '../config/database.js';
import { getCurrentTimestampString } from '../utils/timestamp.js';

// Initialize Stripe with secret key from environment
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

class StripeService {
  /**
   * Create a Stripe Identity verification session
   * @param {number} physicianId - Physician ID from database
   * @param {string} returnUrl - URL to redirect user after verification
   * @returns {object} Verification session data
   */
  static async createVerificationSession(physicianId, returnUrl) {
    try {
      // Create verification session with Stripe
      const verificationSession = await stripe.identity.verificationSessions.create({
        type: 'document',
        metadata: {
          physician_id: physicianId.toString(),
        },
        options: {
          document: {
            require_matching_selfie: true,
            require_id_number: true,
            require_live_capture: true,
            allowed_types: ['driving_license', 'passport', 'id_card'],
          },
        },
        return_url: returnUrl,
      });

      // Update physician table with session ID
      await pool.execute(
        `UPDATE physicians 
         SET identity_session_id = ?, 
             identity_status = 'pending',
             identity_provider = 'stripe',
             updated_on = NOW()
         WHERE id = ?`,
        [verificationSession.id, physicianId]
      );

      return {
        session_id: verificationSession.id,
        url: verificationSession.url,
        status: verificationSession.status,
      };
    } catch (error) {
      console.error('Error creating Stripe verification session:', error);
      throw new Error(`Failed to create verification session: ${error.message}`);
    }
  }

  /**
   * Get verification session status from Stripe
   * @param {string} sessionId - Stripe verification session ID
   * @returns {object} Verification session data
   */
  static async getVerificationSession(sessionId) {
    try {
      const session = await stripe.identity.verificationSessions.retrieve(sessionId);
      return session;
    } catch (error) {
      console.error('Error retrieving verification session:', error);
      throw new Error(`Failed to retrieve verification session: ${error.message}`);
    }
  }

  /**
   * Update physician verification status in database
   * @param {number} physicianId - Physician ID
   * @param {string} status - Verification status
   * @param {object} data - Additional verification data
   */
  static async updatePhysicianVerificationStatus(physicianId, status, data = {}) {
    try {
      const updateFields = ['identity_status = ?', 'updated_on = NOW()'];
      const params = [status];

      if (status === 'verified' && data.verified_at) {
        updateFields.push('identity_verified_at = ?');
        params.push(data.verified_at);
      }

      if (data.verification_data) {
        updateFields.push('stripe_verification_data = ?');
        params.push(JSON.stringify(data.verification_data));
      }

      if (data.error) {
        updateFields.push('stripe_verification_error = ?');
        params.push(data.error);
      }

      params.push(physicianId);

      await pool.execute(
        `UPDATE physicians SET ${updateFields.join(', ')} WHERE id = ?`,
        params
      );
    } catch (error) {
      console.error('Error updating physician verification status:', error);
      throw new Error(`Failed to update verification status: ${error.message}`);
    }
  }

  /**
   * Handle Stripe webhook events
   * @param {object} event - Stripe webhook event
   */
  static async handleWebhook(event) {
    const { type, data } = event;

    switch (type) {
      // Identity Verification Events
      case 'identity.verification_session.processing':
        await this.handleProcessingEvent(data.object);
        break;

      case 'identity.verification_session.verified':
        await this.handleVerifiedEvent(data.object);
        break;

      case 'identity.verification_session.requires_input':
        await this.handleRequiresInputEvent(data.object);
        break;

      case 'identity.verification_session.canceled':
        await this.handleCanceledEvent(data.object);
        break;

      // Remove: identity.verification_session.failed (not selected in webhook)
      // case 'identity.verification_session.failed':
      //   await this.handleFailedEvent(data.object);
      //   break;

      // Setup Intent Events (Payment Methods)
      case 'setup_intent.succeeded':
        await this.handleSetupIntentSucceeded(data.object);
        break;

      case 'setup_intent.setup_failed':
        await this.handleSetupIntentFailed(data.object);
        break;

      case 'setup_intent.canceled':
        await this.handleSetupIntentCanceled(data.object);
        break;

      // Payment Method Events
      case 'payment_method.attached':
        await this.handlePaymentMethodAttached(data.object);
        break;

      // Customer Events (Informational - no action needed)
      case 'customer.created':
      case 'customer.updated':
      case 'setup_intent.created':
        break;

      default:
        break;
    }
  }

  /**
   * Handle verification processing event
   */
  static async handleProcessingEvent(session) {
    try {
      const physicianId = session.metadata?.physician_id;
      if (!physicianId) {
        console.error('No physician_id in session metadata');
        return;
      }

      await this.updatePhysicianVerificationStatus(physicianId, 'pending', {
        verification_data: {
          status: session.status,
          last_error: session.last_error,
        },
      });
    } catch (error) {
      console.error('Error handling processing event:', error);
    }
  }

  /**
   * Handle verification verified event
   */
  static async handleVerifiedEvent(session) {
    try {
      const physicianId = session.metadata?.physician_id;
      if (!physicianId) {
        console.error('No physician_id in session metadata');
        return;
      }

      // Get verification report details
      const verificationData = {
        status: session.status,
        verified_at: getCurrentTimestampString(),
        document_type: session.document?.type,
        document_country: session.document?.country,
        checks: session.checks,
        submitted_at: session.submitted_at,
      };

      await this.updatePhysicianVerificationStatus(physicianId, 'verified', {
        verified_at: verificationData.verified_at,
        verification_data: verificationData,
      });
    } catch (error) {
      console.error('Error handling verified event:', error);
    }
  }

  /**
   * Handle verification requires input event
   */
  static async handleRequiresInputEvent(session) {
    try {
      const physicianId = session.metadata?.physician_id;
      if (!physicianId) {
        console.error('No physician_id in session metadata');
        return;
      }

      await this.updatePhysicianVerificationStatus(physicianId, 'pending', {
        verification_data: {
          status: session.status,
          last_error: session.last_error,
          requires_input: true,
        },
      });
    } catch (error) {
      console.error('Error handling requires_input event:', error);
    }
  }

  /**
   * Handle verification canceled event
   */
  static async handleCanceledEvent(session) {
    try {
      const physicianId = session.metadata?.physician_id;
      if (!physicianId) {
        console.error('No physician_id in session metadata');
        return;
      }

      await this.updatePhysicianVerificationStatus(physicianId, 'pending', {
        verification_data: {
          status: session.status,
          canceled_at: getCurrentTimestampString(),
        },
      });
    } catch (error) {
      console.error('Error handling canceled event:', error);
    }
  }

  /**
   * Handle verification failed event
   */
  static async handleFailedEvent(session) {
    try {
      const physicianId = session.metadata?.physician_id;
      if (!physicianId) {
        console.error('No physician_id in session metadata');
        return;
      }

      const errorMessage = session.last_error?.reason || 'Verification failed';
      const errorDetails = {
        reason: session.last_error?.reason,
        code: session.last_error?.code,
      };

      await this.updatePhysicianVerificationStatus(physicianId, 'failed', {
        error: errorMessage,
        verification_data: {
          status: session.status,
          last_error: session.last_error,
          failed_at: getCurrentTimestampString(),
        },
      });
    } catch (error) {
      console.error('Error handling failed event:', error);
    }
  }

  /**
   * Verify webhook signature
   * @param {string} payload - Raw webhook payload
   * @param {string} signature - Stripe signature header
   * @returns {object} Verified event
   */
  static verifyWebhookSignature(payload, signature) {
    try {
      const event = stripe.webhooks.constructEvent(
        payload,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      );
      return event;
    } catch (error) {
      console.error('Webhook signature verification failed:', error);
      throw new Error('Invalid webhook signature');
    }
  }

  // ==================== DEVELOPER PAYMENT METHODS ====================

  /**
   * Create or retrieve Stripe customer for developer
   * @param {number} developerId - Developer ID
   * @param {string} billingEmail - Billing email
   * @param {string} billingName - Billing name
   * @returns {object} Stripe customer data
   */
  static async createStripeCustomer(developerId, billingEmail, billingName) {
    try {
      // Check if developer already has a Stripe customer
      const [billing] = await pool.execute(
        'SELECT stripe_customer_id FROM developer_billing WHERE developer_id = ?',
        [developerId]
      );

      if (billing[0] && billing[0].stripe_customer_id) {
        // Return existing customer
        const customer = await stripe.customers.retrieve(billing[0].stripe_customer_id);
        return { customer_id: customer.id, customer };
      }

      // Create new Stripe customer
      const customer = await stripe.customers.create({
        email: billingEmail,
        name: billingName,
        metadata: {
          developer_id: developerId.toString(),
        },
      });

      // Update developer_billing with customer ID
      await pool.execute(
        'UPDATE developer_billing SET stripe_customer_id = ? WHERE developer_id = ?',
        [customer.id, developerId]
      );

      return { customer_id: customer.id, customer };
    } catch (error) {
      console.error('Error creating Stripe customer:', error);
      throw new Error(`Failed to create Stripe customer: ${error.message}`);
    }
  }

  /**
   * Create Stripe Setup Intent for payment method setup
   * @param {string} customerId - Stripe customer ID
   * @param {number} developerId - Developer ID for metadata
   * @returns {object} Setup Intent data
   */
  static async createSetupIntent(customerId, developerId) {
    try {
      const setupIntent = await stripe.setupIntents.create({
        customer: customerId,
        usage: 'off_session', // For future payments
        metadata: {
          developer_id: developerId.toString(),
        },
      });

      return {
        id: setupIntent.id,
        client_secret: setupIntent.client_secret,
        status: setupIntent.status,
      };
    } catch (error) {
      console.error('Error creating Setup Intent:', error);
      throw new Error(`Failed to create Setup Intent: ${error.message}`);
    }
  }

  /**
   * Attach payment method to customer and set as default
   * @param {string} customerId - Stripe customer ID
   * @param {string} paymentMethodId - Payment method ID
   * @returns {object} Updated customer
   */
  static async attachPaymentMethodToCustomer(customerId, paymentMethodId) {
    try {
      // Attach payment method to customer
      const paymentMethod = await stripe.paymentMethods.attach(paymentMethodId, {
        customer: customerId,
      });

      // Set as default payment method
      await stripe.customers.update(customerId, {
        invoice_settings: {
          default_payment_method: paymentMethodId,
        },
      });

      return paymentMethod;
    } catch (error) {
      console.error('Error attaching payment method:', error);
      throw new Error(`Failed to attach payment method: ${error.message}`);
    }
  }

  /**
   * Retrieve payment method from Stripe
   * @param {string} paymentMethodId - Payment method ID
   * @returns {object} Payment method data
   */
  static async retrievePaymentMethod(paymentMethodId) {
    try {
      const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
      return paymentMethod;
    } catch (error) {
      console.error('Error retrieving payment method:', error);
      throw new Error(`Failed to retrieve payment method: ${error.message}`);
    }
  }

  /**
   * Update developer billing record with payment method details
   * @param {number} developerId - Developer ID
   * @param {object} paymentMethod - Payment method object from Stripe
   * @param {string} paymentMethodType - Payment method type
   */
  static async updateDeveloperBillingWithPaymentMethod(developerId, paymentMethod, paymentMethodType) {
    try {
      const cardDetails = paymentMethod.card || {};
      const bankDetails = paymentMethod.us_bank_account || {};

      // Build dynamic update query based on payment method type
      let updateFields = [
        'default_payment_method_id = ?',
        'payment_method_type = ?',
        'billing_status = ?',
        'updated_at = NOW()'
      ];
      let values = [
        paymentMethod.id,
        paymentMethodType,
        'active'
      ];

      // Add card-specific fields if it's a card
      if (paymentMethodType === 'card') {
        updateFields.push('card_brand = ?');
        updateFields.push('card_last4 = ?');
        updateFields.push('card_exp_month = ?');
        updateFields.push('card_exp_year = ?');
        updateFields.push('bank_name = NULL');
        updateFields.push('bank_account_type = NULL');
        updateFields.push('bank_last4 = NULL');
        updateFields.push('bank_routing_number = NULL');

        values.push(cardDetails.brand || null);
        values.push(cardDetails.last4 || null);
        values.push(cardDetails.exp_month || null);
        values.push(cardDetails.exp_year || null);
      }

      // Add bank account-specific fields if it's ACH
      if (paymentMethodType === 'ach') {
        updateFields.push('card_brand = NULL');
        updateFields.push('card_last4 = NULL');
        updateFields.push('card_exp_month = NULL');
        updateFields.push('card_exp_year = NULL');
        updateFields.push('bank_name = ?');
        updateFields.push('bank_account_type = ?');
        updateFields.push('bank_last4 = ?');
        updateFields.push('bank_routing_number = ?');

        values.push(bankDetails.bank_name || null);
        values.push(bankDetails.account_type || null);
        values.push(bankDetails.last4 || null);
        values.push(bankDetails.routing_number ? bankDetails.routing_number.slice(-4) : null);
      }

      values.push(developerId);

      await pool.execute(
        `UPDATE developer_billing SET ${updateFields.join(', ')} WHERE developer_id = ?`,
        values
      );
    } catch (error) {
      console.error('Error updating developer billing:', error);
      throw new Error(`Failed to update developer billing: ${error.message}`);
    }
  }

  /**
   * Get payment methods for a customer
   * @param {string} customerId - Stripe customer ID
   * @returns {array} Payment methods
   */
  static async getCustomerPaymentMethods(customerId) {
    try {
      const paymentMethods = await stripe.paymentMethods.list({
        customer: customerId,
        type: 'card',
      });
      return paymentMethods.data;
    } catch (error) {
      console.error('Error retrieving payment methods:', error);
      throw new Error(`Failed to retrieve payment methods: ${error.message}`);
    }
  }

  /**
   * Handle Setup Intent webhook events
   * @param {object} event - Stripe webhook event
   */
  static async handleSetupIntentWebhook(event) {
    const { type, data } = event;

    switch (type) {
      case 'setup_intent.succeeded':
        await this.handleSetupIntentSucceeded(data.object);
        break;

      case 'setup_intent.failed':
        await this.handleSetupIntentFailed(data.object);
        break;

      case 'setup_intent.canceled':
        await this.handleSetupIntentCanceled(data.object);
        break;

      default:
        break;
    }
  }

  /**
   * Handle Setup Intent succeeded event
   */
  static async handleSetupIntentSucceeded(setupIntent) {
    try {
      // Get customer to retrieve developer_id from metadata
      const customer = await stripe.customers.retrieve(setupIntent.customer);
      const developerId = customer.metadata?.developer_id;

      if (!developerId) {
        console.error('No developer_id in customer metadata');
        return;
      }

      // Get payment method details
      const paymentMethod = await stripe.paymentMethods.retrieve(setupIntent.payment_method);

      // Map Stripe payment method type to database ENUM (only card and ach supported)
      const paymentMethodTypeMap = {
        'card': 'card',
        'us_bank_account': 'ach',
        'link': 'card',
      };
      const paymentMethodType = paymentMethodTypeMap[paymentMethod.type] || 'card';

      // Update developer billing with payment method details
      await this.updateDeveloperBillingWithPaymentMethod(
        parseInt(developerId),
        paymentMethod,
        paymentMethodType
      );
    } catch (error) {
      console.error('Error handling Setup Intent succeeded:', error);
    }
  }

  /**
   * Handle Setup Intent failed event
   */
  static async handleSetupIntentFailed(setupIntent) {
    try {
      // Get customer to retrieve developer_id from metadata
      const customer = await stripe.customers.retrieve(setupIntent.customer);
      const developerId = customer.metadata?.developer_id;
      
      if (!developerId) {
        console.error('No developer_id in customer metadata');
        return;
      }

      const errorMessage = setupIntent.last_setup_error?.message || 'Setup failed';

      // Update developer billing with error
      await pool.execute(
        `UPDATE developer_billing 
         SET stripe_verification_error = ?,
             updated_at = NOW()
         WHERE developer_id = ?`,
        [errorMessage, parseInt(developerId)]
      );
    } catch (error) {
      console.error('Error handling Setup Intent failed:', error);
    }
  }

  /**
   * Handle Setup Intent canceled event
   */
  static async handleSetupIntentCanceled(setupIntent) {
    try {
      // Get customer to retrieve developer_id from metadata
      const customer = await stripe.customers.retrieve(setupIntent.customer);
      const developerId = customer.metadata?.developer_id;
      
      if (!developerId) {
        console.error('No developer_id in customer metadata');
        return;
      }
    } catch (error) {
      console.error('Error handling Setup Intent canceled:', error);
    }
  }

  /**
   * Handle payment method attached event
   */
  static async handlePaymentMethodAttached(paymentMethod) {
    try {
      const customer = await stripe.customers.retrieve(paymentMethod.customer);
      const developerId = customer.metadata?.developer_id;
      
      if (!developerId) {
        console.error('No developer_id in customer metadata');
        return;
      }
    } catch (error) {
      console.error('Error handling payment method attached:', error);
    }
  }
}

export default StripeService;
