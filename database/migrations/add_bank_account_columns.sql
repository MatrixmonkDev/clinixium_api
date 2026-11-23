-- Add bank account columns to developer_billing table
-- These columns store US bank account (ACH) payment method details

ALTER TABLE developer_billing
ADD COLUMN bank_name VARCHAR(100) NULL COMMENT 'Bank name',
ADD COLUMN bank_account_type ENUM('checking', 'savings') NULL COMMENT 'Bank account type',
ADD COLUMN bank_last4 VARCHAR(4) NULL COMMENT 'Last 4 digits of bank account',
ADD COLUMN bank_routing_number VARCHAR(9) NULL COMMENT 'Last 4 of routing number for display only';
