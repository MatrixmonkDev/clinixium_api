-- Migration: Create profile_change_audit_log table
-- This table tracks all profile update requests and audit history

CREATE TABLE IF NOT EXISTS `profile_change_audit_log` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `log_uuid` char(36) NOT NULL COMMENT 'Unique identifier for the log entry',
  `user_type` enum('P','D') NOT NULL COMMENT 'P=Physician, D=Developer',
  `user_id` int NOT NULL COMMENT 'Reference to physicians.id or developer_mst.id',
  `table_name` varchar(50) NOT NULL COMMENT 'Which table to update (physicians, developer_mst, developer_organizations, etc.)',
  `old_data` json NOT NULL COMMENT 'Snapshot of current data before update',
  `new_data` json NOT NULL COMMENT 'New data waiting to be applied/that was applied',
  `changed_fields` json NOT NULL COMMENT 'List of fields that changed with old/new values',
  `request_status` enum('pending','approved','rejected','cancelled') DEFAULT 'pending',
  `submitted_at` datetime NOT NULL,
  `reviewed_by` int DEFAULT NULL COMMENT 'admin_mst.id of the admin who reviewed',
  `reviewed_at` datetime DEFAULT NULL,
  `admin_notes` text COMMENT 'Notes from admin when approving/rejecting',
  `reason_for_rejection` varchar(500) DEFAULT NULL,
  `changed_by_user_type` enum('P','D') NOT NULL COMMENT 'Who submitted the change',
  `changed_by_user_id` int NOT NULL COMMENT 'ID of the user who submitted the change',
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(500) DEFAULT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  `status` tinyint DEFAULT '1' COMMENT '1=active, 0=archived',
  PRIMARY KEY (`id`),
  UNIQUE KEY `log_uuid` (`log_uuid`),
  KEY `idx_user` (`user_type`, `user_id`),
  KEY `idx_status` (`request_status`),
  KEY `idx_submitted` (`submitted_at`),
  KEY `idx_table` (`table_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add has_pending_updates column to physicians table
-- Note: Check if column exists before adding to avoid errors on re-run
SET @col_exists = (SELECT COUNT(*) FROM information_schema.columns 
                  WHERE table_schema = DATABASE() 
                  AND table_name = 'physicians' 
                  AND column_name = 'has_pending_updates');

SET @sql = IF(@col_exists = 0, 
  'ALTER TABLE `physicians` ADD COLUMN `has_pending_updates` tinyint(1) DEFAULT ''0'' COMMENT ''1 if user has pending profile update requests''',
  'SELECT ''Column already exists'' as message');

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Add has_pending_updates column to developer_mst table
SET @col_exists = (SELECT COUNT(*) FROM information_schema.columns 
                  WHERE table_schema = DATABASE() 
                  AND table_name = 'developer_mst' 
                  AND column_name = 'has_pending_updates');

SET @sql = IF(@col_exists = 0, 
  'ALTER TABLE `developer_mst` ADD COLUMN `has_pending_updates` tinyint(1) DEFAULT ''0'' COMMENT ''1 if user has pending profile update requests''',
  'SELECT ''Column already exists'' as message');

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
