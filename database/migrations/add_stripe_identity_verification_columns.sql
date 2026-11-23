-- Add Stripe Identity verification columns to physicians table
-- These columns store detailed verification data from Stripe Identity

ALTER TABLE physicians
ADD COLUMN stripe_verification_data JSON NULL COMMENT 'Full verification report from Stripe Identity',
ADD COLUMN stripe_verification_error TEXT NULL COMMENT 'Error message if verification failed';

-- Create index on identity_status for faster queries
CREATE INDEX idx_identity_status ON physicians(identity_status);

-- Create index on identity_provider for filtering by verification method
CREATE INDEX idx_identity_provider ON physicians(identity_provider);
