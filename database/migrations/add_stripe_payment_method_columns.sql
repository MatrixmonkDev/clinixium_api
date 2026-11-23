-- Add Stripe payment method columns to developer_billing table
-- These columns store payment method details for developer billing

ALTER TABLE developer_billing
ADD COLUMN default_payment_method_id VARCHAR(255) NULL COMMENT 'Stripe payment method ID',
ADD COLUMN card_brand VARCHAR(50) NULL COMMENT 'Card brand (visa, mastercard, etc.)',
ADD COLUMN card_last4 VARCHAR(4) NULL COMMENT 'Last 4 digits of card',
ADD COLUMN card_exp_month INT NULL COMMENT 'Card expiry month',
ADD COLUMN card_exp_year INT NULL COMMENT 'Card expiry year',
ADD COLUMN payment_method_type ENUM('card', 'ach') NULL COMMENT 'Payment method type',
ADD COLUMN trial_ends_at DATETIME NULL COMMENT 'Trial period end date',
ADD COLUMN billing_status ENUM('trial', 'active', 'past_due', 'canceled') DEFAULT 'trial' COMMENT 'Billing status';

-- Create index on default_payment_method_id for faster queries
CREATE INDEX idx_default_payment_method ON developer_billing(default_payment_method_id);

-- Create index on billing_status for filtering
CREATE INDEX idx_billing_status ON developer_billing(billing_status);
