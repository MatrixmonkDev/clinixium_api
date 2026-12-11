-- ============================================
-- ADD thumbnail TO validation_projects TABLE
-- Run this to add thumbnail image support for projects
-- ============================================

-- Add thumbnail column
ALTER TABLE `validation_projects`
  ADD COLUMN `thumbnail` VARCHAR(500) NULL AFTER `description`;

-- Verify the change
DESCRIBE `validation_projects`;
