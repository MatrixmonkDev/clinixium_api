-- ============================================
-- ADD project_id TO kasm_hosts TABLE
-- Run this if you already created kasm_hosts table before the latest update
-- ============================================

-- Add project_id column
ALTER TABLE `kasm_hosts`
  ADD COLUMN `project_id` INT NULL AFTER `developer_id`;

-- Add index for project_id
ALTER TABLE `kasm_hosts`
  ADD KEY `idx_project` (`project_id`);

-- Add foreign key constraint
ALTER TABLE `kasm_hosts`
  ADD CONSTRAINT `fk_kasmhost_project` FOREIGN KEY (`project_id`)
    REFERENCES `validation_projects` (`id`) ON DELETE SET NULL;

-- Verify the change
DESCRIBE `kasm_hosts`;
