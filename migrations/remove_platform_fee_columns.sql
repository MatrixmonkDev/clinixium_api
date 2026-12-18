-- Remove platform fee columns from validation_projects table
-- Run this migration to remove platform_fee_percent and platform_fee_amount columns

ALTER TABLE `validation_projects`
  DROP COLUMN `platform_fee_percent`,
  DROP COLUMN `platform_fee_amount`;
