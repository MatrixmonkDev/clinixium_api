-- ============================================
-- REMOVE project_id FROM kasm_hosts TABLE
-- Reason: Kasm host is developer-specific, not project-specific
-- ============================================

-- Drop foreign key constraint
ALTER TABLE `kasm_hosts`
  DROP FOREIGN KEY `fk_kasmhost_project`;

-- Drop index for project_id
ALTER TABLE `kasm_hosts`
  DROP KEY `idx_project`;

-- Drop project_id column
ALTER TABLE `kasm_hosts`
  DROP COLUMN `project_id`;

-- Verify the change
DESCRIBE `kasm_hosts`;
