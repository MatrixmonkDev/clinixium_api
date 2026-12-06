-- =====================================================
-- ALIGN EXISTING VALIDATION PROJECT TABLES TO 4-STEP UI
-- Run this if validation_project_tables.sql was already applied
-- =====================================================

-- validation_projects: payment fields from Publish step
ALTER TABLE `validation_projects`
  ADD COLUMN IF NOT EXISTS `payment_method` enum('credit_card','wire_transfer','ach') DEFAULT NULL AFTER `technical_support_email`,
  ADD COLUMN IF NOT EXISTS `funding_confirmed` tinyint DEFAULT 0 AFTER `payment_method`;

-- eligibility: UI includes minimum platform rating
ALTER TABLE `project_eligibility_rules`
  MODIFY `rule_type` enum('experience','certification','license','rating','other') NOT NULL;

-- volume settings: match Workforce "Volume & throughput" fields
ALTER TABLE `project_volume_settings`
  ADD COLUMN IF NOT EXISTS `hours_per_physician` decimal(10,2) DEFAULT 0 AFTER `forms_per_case`,
  ADD COLUMN IF NOT EXISTS `forms_per_hour` decimal(10,2) DEFAULT 0 AFTER `hours_per_physician`,
  ADD COLUMN IF NOT EXISTS `max_forms_per_physician` int DEFAULT 0 AFTER `forms_per_hour`,
  ADD COLUMN IF NOT EXISTS `independent_review_count` int DEFAULT 1 AFTER `max_forms_per_physician`;

ALTER TABLE `project_volume_settings`
  DROP COLUMN IF EXISTS `cases_per_physician`,
  DROP COLUMN IF EXISTS `throughput_per_day`,
  DROP COLUMN IF EXISTS `estimated_completion_days`;

-- unique project_id so upserts work
ALTER TABLE `project_volume_settings`
  ADD UNIQUE KEY `unique_volume_project` (`project_id`);

-- terms: UI checkboxes + payment method (drop unused NDA/PHI/accuracy)
ALTER TABLE `project_terms_acceptance`
  ADD COLUMN IF NOT EXISTS `payment_method` enum('credit_card','wire_transfer','ach') DEFAULT NULL AFTER `project_id`,
  ADD COLUMN IF NOT EXISTS `escrow_terms_accepted` tinyint DEFAULT 0 AFTER `payment_terms_accepted_at`,
  ADD COLUMN IF NOT EXISTS `escrow_terms_accepted_at` datetime DEFAULT NULL AFTER `escrow_terms_accepted`,
  ADD COLUMN IF NOT EXISTS `funding_confirmed` tinyint DEFAULT 0 AFTER `escrow_terms_accepted_at`,
  ADD COLUMN IF NOT EXISTS `funding_confirmed_at` datetime DEFAULT NULL AFTER `funding_confirmed`;

ALTER TABLE `project_terms_acceptance`
  DROP COLUMN IF EXISTS `nda_accepted`,
  DROP COLUMN IF EXISTS `nda_accepted_at`,
  DROP COLUMN IF EXISTS `phi_compliance_accepted`,
  DROP COLUMN IF EXISTS `phi_compliance_accepted_at`,
  DROP COLUMN IF EXISTS `accuracy_confirmation`,
  DROP COLUMN IF EXISTS `accuracy_confirmed_at`;

ALTER TABLE `project_terms_acceptance`
  ADD UNIQUE KEY `unique_terms_project` (`project_id`);

ALTER TABLE `project_submission_checklist`
  ADD UNIQUE KEY `unique_checklist_item` (`project_id`, `sort_order`);

-- tables with no UI fields
DROP TABLE IF EXISTS `project_consistency_checks`;
DROP TABLE IF EXISTS `project_workspace_settings`;
