-- ============================================
-- KASM CAST-LINK INTEGRATION MIGRATION
-- Version: Dec 2026
-- Description: Add tables for Kasm host management, physician access, and audit logging
-- ============================================

-- IMPORTANT: BACKUP YOUR DATABASE BEFORE RUNNING THIS MIGRATION
-- Run: mysql -u your_user -p your_database < migrations/add_kasm_cast_link_tables.sql

-- ============================================
-- 1. CREATE kasm_hosts TABLE
-- Tracks each developer's Kasm server host
-- ============================================
CREATE TABLE IF NOT EXISTS `kasm_hosts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `developer_id` INT NOT NULL,
  `project_id` INT NULL,
  `host` VARCHAR(255) NOT NULL,
  `status` ENUM('pending','approved','rejected','disabled') NOT NULL DEFAULT 'pending',
  `checklist_confirmed_at` DATETIME DEFAULT NULL,
  `rejection_reason` VARCHAR(500) DEFAULT NULL,
  `reviewed_by` INT DEFAULT NULL,
  `reviewed_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `record_status` TINYINT(4) NOT NULL DEFAULT 1 COMMENT '1=active, 0=deleted',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_host` (`host`),
  KEY `idx_developer` (`developer_id`),
  KEY `idx_project` (`project_id`),
  KEY `idx_status` (`status`),
  KEY `idx_record_status` (`record_status`),
  CONSTRAINT `fk_kasmhost_developer` FOREIGN KEY (`developer_id`)
    REFERENCES `developer_mst` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_kasmhost_project` FOREIGN KEY (`project_id`)
    REFERENCES `validation_projects` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 2. ALTER validation_projects TABLE
-- Add Kasm-related columns
-- ============================================
ALTER TABLE `validation_projects`
  ADD COLUMN IF NOT EXISTS `kasm_host_id` INT NULL AFTER `kasm_workspace_reference`,
  ADD COLUMN IF NOT EXISTS `kasm_link_valid_until` DATE NULL AFTER `kasm_host_id`,
  ADD COLUMN IF NOT EXISTS `kasm_link_updated_at` DATETIME NULL AFTER `kasm_link_valid_until`,
  ADD COLUMN IF NOT EXISTS `kasm_rotation_requested_at` DATETIME NULL AFTER `kasm_link_updated_at`,
  ADD KEY IF NOT EXISTS `idx_kasm_host` (`kasm_host_id`),
  ADD CONSTRAINT IF NOT EXISTS `fk_project_kasm_host` FOREIGN KEY (`kasm_host_id`)
    REFERENCES `kasm_hosts` (`id`) ON DELETE SET NULL;

-- ============================================
-- 3. CREATE project_physicians TABLE
-- Links physicians to projects with approval status
-- ============================================
CREATE TABLE IF NOT EXISTS `project_physicians` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `project_id` INT NOT NULL,
  `physician_id` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('requested','approved','rejected','revoked') NOT NULL DEFAULT 'requested',
  `requested_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_by` INT DEFAULT NULL,
  `reviewed_at` DATETIME DEFAULT NULL,
  `reason` VARCHAR(500) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `record_status` TINYINT(4) NOT NULL DEFAULT 1 COMMENT '1=active, 0=deleted',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_project_physician` (`project_id`, `physician_id`),
  KEY `idx_physician` (`physician_id`),
  KEY `idx_status` (`status`),
  KEY `idx_record_status` (`record_status`),
  CONSTRAINT `fk_pp_project` FOREIGN KEY (`project_id`)
    REFERENCES `validation_projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pp_physician` FOREIGN KEY (`physician_id`)
    REFERENCES `physicians` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 4. CREATE workspace_access_log TABLE
-- Audit trail for all link issuances and denials
-- ============================================
CREATE TABLE IF NOT EXISTS `workspace_access_log` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `project_id` INT NULL,
  `user_type` ENUM('developer','physician','admin') NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `event` ENUM('link_issued','link_denied','link_changed','host_approved','access_revoked') NOT NULL,
  `ip` VARCHAR(45) DEFAULT NULL,
  `user_agent` VARCHAR(255) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `record_status` TINYINT(4) NOT NULL DEFAULT 1 COMMENT '1=active, 0=deleted',
  PRIMARY KEY (`id`),
  KEY `idx_project` (`project_id`, `created_at`),
  KEY `idx_user` (`user_type`, `user_id`),
  KEY `idx_record_status` (`record_status`),
  CONSTRAINT `fk_wal_project` FOREIGN KEY (`project_id`)
    REFERENCES `validation_projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 5. CLEANUP OLD DATA
-- ============================================

-- Clean placeholder URLs from draft projects only
UPDATE `validation_projects`
SET `kasm_workspace_url` = NULL
WHERE `kasm_workspace_url` = 'https://kasm.example.com'
  AND `status` = 'draft';

-- Update physician_login_instructions default text
UPDATE `validation_projects`
SET `physician_login_instructions` = 'Click Open workspace. No separate login is needed.'
WHERE `physician_login_instructions` = 'Open the Kasm URL and sign in with your Clinixium credentials.';

-- ============================================
-- 6. DELETE OLD KASM CREDENTIALS (SECURITY CLEANUP)
-- ============================================
-- WARNING: Only run this after deleting the corresponding Kasm user from your Kasm panel
-- DELETE FROM `kasm_credentials` WHERE `id` = 3;

-- ============================================
-- 7. ADD RECORD_STATUS TO EXISTING TABLES (if not exists)
-- ============================================

-- Add record_status to kasm_hosts (already added above)

-- Add record_status to project_physicians (already added above)

-- Add record_status to workspace_access_log (already added above)

-- ============================================
-- MIGRATION COMPLETE
-- ============================================
-- Next steps:
-- 1. Delete the old Kasm user from your Kasm panel (user id from kasm_credentials table)
-- 2. Uncomment and run the DELETE statement in section 6 above
-- 3. For Project 1 (pending_review with placeholder URL), admin should reject it so developer can fix Step 3
-- 4. Update the API routes to use the new tables
-- 5. Update the frontend to display host status and manage physician access
