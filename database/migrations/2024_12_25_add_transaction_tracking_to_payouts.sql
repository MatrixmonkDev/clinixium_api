-- Add transaction tracking to payouts table
-- This migration adds transaction_id and transaction_type to track individual transactions
-- and removes the need for separate physician_wallets and wallet_transactions tables

-- Add transaction tracking columns to payouts table
ALTER TABLE `payouts`
ADD COLUMN `transaction_id` char(36) DEFAULT NULL COMMENT 'Unique transaction identifier' AFTER `payout_uuid`,
ADD COLUMN `transaction_type` enum('credit','debit') DEFAULT 'credit' COMMENT 'credit = money earned, debit = money withdrawn' AFTER `transaction_id`,
ADD COLUMN `transaction_description` varchar(255) DEFAULT NULL COMMENT 'Description of the transaction' AFTER `transaction_type`,
ADD UNIQUE KEY `idx_transaction_id` (`transaction_id`);

-- Update existing payout records to have transaction_id for completed payouts
UPDATE `payouts`
SET `transaction_id` = CONCAT('txn_', MD5(CONCAT(id, created_at))),
    `transaction_type` = 'credit',
    `transaction_description` = CONCAT('Payout for project ', project_id)
WHERE `transaction_id` IS NULL AND `payout_status` = 'completed';
