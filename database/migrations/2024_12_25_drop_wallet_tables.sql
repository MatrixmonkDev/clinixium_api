-- Drop physician_wallets and wallet_transactions tables
-- This migration removes the old wallet tables after migrating data to payouts table

-- Disable foreign key checks temporarily
SET FOREIGN_KEY_CHECKS = 0;

-- Drop wallet_transactions table
DROP TABLE IF EXISTS `wallet_transactions`;

-- Drop physician_wallets table
DROP TABLE IF EXISTS `physician_wallets`;

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;
