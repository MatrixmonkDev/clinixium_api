-- ============================================
-- FIX: Keep workspace_access_log.project_id nullable
-- Run this if you already ran the main migration before the latest update
-- project_id is NULL for host_approved events (project-independent)
-- ============================================

-- Ensure project_id is nullable
ALTER TABLE `workspace_access_log`
  MODIFY COLUMN `project_id` INT NULL;

-- Verify the change
DESCRIBE `workspace_access_log`;
