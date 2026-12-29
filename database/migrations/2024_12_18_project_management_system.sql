-- ================================================
-- CLINIXIUM PROJECT MANAGEMENT & PAYMENT SYSTEM
-- Migration Script
-- Date: 2024-12-18
-- ================================================

-- This script updates existing tables and creates new tables
-- for the project management and payment system functionality.

SET FOREIGN_KEY_CHECKS = 0;

-- ================================================
-- PART 1: UPDATE EXISTING TABLES
-- ================================================

-- ------------------------------------------------
-- 1. UPDATE project_cases table
-- Remove global status and add counters
-- ------------------------------------------------
ALTER TABLE `project_cases` 
  DROP COLUMN `status`,
  ADD COLUMN `total_assigned_count` int DEFAULT 0 COMMENT 'Total physicians assigned to this case' AFTER `case_number`,
  ADD COLUMN `total_completed_count` int DEFAULT 0 COMMENT 'Total physicians who completed this case' AFTER `total_assigned_count`,
  ADD COLUMN `sort_order` int DEFAULT 0 COMMENT 'Display order' AFTER `total_completed_count`,
  ADD COLUMN `updated_at` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP AFTER `sort_order`;


-- ------------------------------------------------
-- 2. UPDATE project_physicians table
-- Add tracking fields using user_type and user_id for approval
-- ------------------------------------------------
ALTER TABLE `project_physicians` 
  ADD COLUMN `reviewed_by_user_type` enum('A','D') DEFAULT NULL COMMENT 'User type who reviewed (A=Admin, D=Developer)' AFTER `status`,
  ADD COLUMN `reviewed_by_user_id` int DEFAULT NULL COMMENT 'User ID who reviewed' AFTER `reviewed_by_user_type`,
  ADD COLUMN `rejection_reason` text DEFAULT NULL COMMENT 'Reason for rejection' AFTER `reviewed_by_user_id`;


-- ------------------------------------------------
-- 3. UPDATE form_submissions table
-- Add project and case linkage
-- ------------------------------------------------
ALTER TABLE `form_submissions` 
  ADD COLUMN `project_id` int DEFAULT NULL COMMENT 'Linked project ID' AFTER `category_id`,
  ADD COLUMN `case_id` int DEFAULT NULL COMMENT 'Linked case ID' AFTER `project_id`,
  ADD COLUMN `physician_case_assignment_id` bigint UNSIGNED DEFAULT NULL COMMENT 'Link to physician_case_assignments' AFTER `case_id`,
  ADD COLUMN `assignment_uuid` char(36) DEFAULT NULL COMMENT 'Assignment UUID for tracking' AFTER `physician_case_assignment_id`,
  ADD INDEX `idx_project` (`project_id`),
  ADD INDEX `idx_case` (`case_id`),
  ADD INDEX `idx_assignment` (`physician_case_assignment_id`);


-- ================================================
-- PART 2: CREATE NEW TABLES
-- ================================================

-- ------------------------------------------------
-- 4. CREATE physician_case_assignments table
-- Track individual physician progress per case
-- This solves the multi-physician status tracking issue
-- ------------------------------------------------
CREATE TABLE IF NOT EXISTS `physician_case_assignments` (
  `id` bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  `assignment_uuid` char(36) NOT NULL COMMENT 'Unique identifier for this assignment',
  `project_id` int NOT NULL COMMENT 'Reference to validation_projects',
  `case_id` int NOT NULL COMMENT 'Reference to project_cases',
  `physician_id` bigint UNSIGNED NOT NULL COMMENT 'Reference to physicians',
  `status` enum('assigned','in_progress','submitted','under_review','clarification_requested','approved','completed') 
    DEFAULT 'assigned' COMMENT 'Current status of this physician on this case',
  `assigned_at` datetime DEFAULT CURRENT_TIMESTAMP COMMENT 'When case was assigned to physician',
  `started_at` datetime DEFAULT NULL COMMENT 'When physician started working (first form submit)',
  `submitted_at` datetime DEFAULT NULL COMMENT 'When physician submitted all forms',
  `reviewed_at` datetime DEFAULT NULL COMMENT 'When admin reviewed submission',
  `completed_at` datetime DEFAULT NULL COMMENT 'When case was marked complete',
  `reviewer_comments` text DEFAULT NULL COMMENT 'Comments from reviewer',
  `clarification_requests` json DEFAULT NULL COMMENT 'Array of clarification requests',
  `is_active` tinyint DEFAULT 1 COMMENT '1=active, 0=inactive',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `assignment_uuid` (`assignment_uuid`),
  UNIQUE KEY `unique_physician_case` (`case_id`, `physician_id`),
  KEY `idx_project` (`project_id`),
  KEY `idx_physician` (`physician_id`),
  KEY `idx_status` (`status`),
  FOREIGN KEY (`project_id`) REFERENCES `validation_projects`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`case_id`) REFERENCES `project_cases`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`physician_id`) REFERENCES `physicians`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tracks individual physician progress per case';


-- ------------------------------------------------
-- 6. CREATE physician_wallets table
-- Internal wallet balance for each physician
-- ------------------------------------------------
CREATE TABLE IF NOT EXISTS `physician_wallets` (
  `id` bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  `physician_id` bigint UNSIGNED NOT NULL COMMENT 'Reference to physicians',
  `current_balance` decimal(12,2) DEFAULT 0.00 COMMENT 'Current wallet balance',
  `total_earned` decimal(12,2) DEFAULT 0.00 COMMENT 'Total earnings lifetime',
  `total_withdrawn` decimal(12,2) DEFAULT 0.00 COMMENT 'Total withdrawn lifetime',
  `is_active` tinyint DEFAULT 1 COMMENT '1=active, 0=inactive',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `physician_id` (`physician_id`),
  FOREIGN KEY (`physician_id`) REFERENCES `physicians`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Internal wallet balance for physicians';


-- ------------------------------------------------
-- 7. CREATE payouts table
-- Payout records for completed assignments
-- ------------------------------------------------
CREATE TABLE IF NOT EXISTS `payouts` (
  `id` bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  `payout_uuid` char(36) NOT NULL COMMENT 'Unique identifier for payout',
  `assignment_id` int NOT NULL COMMENT 'Reference to project_physicians.id',
  `physician_id` bigint UNSIGNED NOT NULL COMMENT 'Reference to physicians',
  `project_id` int NOT NULL COMMENT 'Reference to validation_projects',
  `amount` decimal(12,2) NOT NULL COMMENT 'Payout amount',
  `payout_status` enum('pending','approved','processing','completed','failed') DEFAULT 'pending' COMMENT 'Current payout status',
  `payout_method` enum('internal_wallet','stripe_sandbox','stripe_live') DEFAULT 'internal_wallet' COMMENT 'Payment method',
  `stripe_transfer_id` varchar(255) DEFAULT NULL COMMENT 'Stripe transfer ID (for live payments)',
  `approved_by` int DEFAULT NULL COMMENT 'Admin ID who approved payout',
  `approved_at` datetime DEFAULT NULL COMMENT 'Timestamp of approval',
  `processed_at` datetime DEFAULT NULL COMMENT 'Timestamp when processing started',
  `completed_at` datetime DEFAULT NULL COMMENT 'Timestamp when payout completed',
  `failure_reason` text DEFAULT NULL COMMENT 'Reason if payout failed',
  `admin_notes` text DEFAULT NULL COMMENT 'Admin notes for this payout',
  `is_active` tinyint DEFAULT 1 COMMENT '1=active, 0=inactive',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payout_uuid` (`payout_uuid`),
  KEY `idx_physician` (`physician_id`),
  KEY `idx_assignment` (`assignment_id`),
  KEY `idx_project` (`project_id`),
  KEY `idx_status` (`payout_status`),
  FOREIGN KEY (`assignment_id`) REFERENCES `project_physicians`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`physician_id`) REFERENCES `physicians`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`project_id`) REFERENCES `validation_projects`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Payout records for completed assignments';


-- ------------------------------------------------
-- 8. CREATE wallet_transactions table
-- Transaction history for wallet
-- ------------------------------------------------
CREATE TABLE IF NOT EXISTS `wallet_transactions` (
  `id` bigint UNSIGNED NOT NULL AUTO_INCREMENT,
  `transaction_uuid` char(36) NOT NULL COMMENT 'Unique identifier for transaction',
  `physician_id` bigint UNSIGNED NOT NULL COMMENT 'Reference to physicians',
  `payout_id` bigint UNSIGNED DEFAULT NULL COMMENT 'Reference to payouts',
  `transaction_type` enum('credit','debit') NOT NULL COMMENT 'credit = money in, debit = money out',
  `amount` decimal(12,2) NOT NULL COMMENT 'Transaction amount',
  `balance_before` decimal(12,2) NOT NULL COMMENT 'Balance before transaction',
  `balance_after` decimal(12,2) NOT NULL COMMENT 'Balance after transaction',
  `description` varchar(255) DEFAULT NULL COMMENT 'Transaction description',
  `reference_id` varchar(255) DEFAULT NULL COMMENT 'Reference to related entity',
  `is_active` tinyint DEFAULT 1 COMMENT '1=active, 0=inactive',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_uuid` (`transaction_uuid`),
  KEY `idx_physician` (`physician_id`),
  KEY `idx_payout` (`payout_id`),
  KEY `idx_type` (`transaction_type`),
  FOREIGN KEY (`physician_id`) REFERENCES `physicians`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`payout_id`) REFERENCES `payouts`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Transaction history for physician wallets';


SET FOREIGN_KEY_CHECKS = 1;

-- ================================================
-- MIGRATION COMPLETE
-- ================================================
-- 
-- Summary of changes:
--
-- UPDATED TABLES:
-- 1. project_cases - Removed status column, added counters (total_assigned_count, total_completed_count), sort_order, updated_at
-- 2. project_physicians - Added reviewed_by_user_type, reviewed_by_user_id, rejection_reason
-- 3. form_submissions - Added project and case linkage
--
-- CREATED TABLES:
-- 4. physician_case_assignments - Track individual physician progress per case
-- 5. physician_wallets - Internal wallet balance
-- 6. payouts - Payout records
-- 7. wallet_transactions - Transaction history
--
-- ================================================
