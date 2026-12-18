-- Change date columns to datetime to support date with time
-- Run this migration on existing databases to update date fields to datetime
-- Also removes deprecated columns: kasm_workspace_reference, kasm_link_valid_until, anonymized_case_id_prefix, independent_review_count

ALTER TABLE `validation_projects`
  MODIFY COLUMN `start_date` datetime DEFAULT NULL,
  MODIFY COLUMN `deadline` datetime DEFAULT NULL,
  MODIFY COLUMN `workspace_available_from` datetime DEFAULT NULL,
  MODIFY COLUMN `workspace_available_until` datetime DEFAULT NULL,
  MODIFY COLUMN `physician_access_expiry` datetime DEFAULT NULL,
  DROP COLUMN `kasm_workspace_reference`,
  DROP COLUMN `kasm_link_valid_until`,
  DROP COLUMN `anonymized_case_id_prefix`;

ALTER TABLE `project_volume_settings`
  DROP COLUMN `independent_review_count`;
