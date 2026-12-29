-- Migrate existing wallet_transactions to payouts table
-- This migration migrates data from wallet_transactions table to payouts table
-- and handles both payout-linked transactions and standalone transactions

-- Step 1: Update payouts with transaction data from wallet_transactions
-- For wallet_transactions that are linked to a payout_id
UPDATE `payouts` p
INNER JOIN `wallet_transactions` wt ON p.id = wt.payout_id
SET
    p.transaction_id = wt.transaction_uuid,
    p.transaction_type = wt.transaction_type,
    p.transaction_description = wt.description
WHERE p.transaction_id IS NULL OR p.transaction_id = '';

-- Step 2: Create new payout records for standalone wallet_transactions (those without payout_id)
-- These are manual credits/debits that weren't tied to a specific payout
INSERT INTO `payouts` (
    `payout_uuid`,
    `transaction_id`,
    `transaction_type`,
    `transaction_description`,
    `physician_id`,
    `physician_amount`,
    `payout_status`,
    `payout_method`,
    `approved_by`,
    `approved_at`,
    `completed_at`,
    `admin_notes`,
    `is_active`,
    `created_at`,
    `updated_at`
)
SELECT
    CONCAT('standalone_', wt.transaction_uuid) as payout_uuid,
    wt.transaction_uuid as transaction_id,
    wt.transaction_type,
    wt.description as transaction_description,
    wt.physician_id,
    CASE
        WHEN wt.transaction_type = 'credit' THEN wt.amount
        ELSE 0
    END as physician_amount,
    'completed' as payout_status,
    'internal_wallet' as payout_method,
    NULL as approved_by,
    wt.created_at as approved_at,
    wt.created_at as completed_at,
    CONCAT('Migrated from wallet_transactions. Reference: ', wt.reference_id) as admin_notes,
    wt.is_active,
    wt.created_at,
    wt.created_at
FROM `wallet_transactions` wt
WHERE wt.payout_id IS NULL AND wt.is_active = 1;

-- Step 3: Backfill project_id for standalone transactions
-- Since standalone transactions don't have a project, set to NULL or 0
UPDATE `payouts`
SET `project_id` = NULL,
    `assignment_id` = NULL
WHERE `payout_uuid` LIKE 'standalone_%';
