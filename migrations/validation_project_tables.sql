-- =====================================================
-- VALIDATION PROJECT TABLES (4-step wizard)
-- Setup -> Workforce -> Tools -> Publish
-- Use this file to CREATE all project tables.
-- Prerequisites: developer_mst, medical_departments,
-- medical_categories, form_templates
-- =====================================================

-- Optional: pricing columns on medical_departments
-- Skip if these columns already exist.
-- ALTER TABLE `medical_departments`
--   ADD COLUMN `base_hourly_rate` decimal(10,2) DEFAULT NULL,
--   ADD COLUMN `currency` varchar(3) DEFAULT 'USD',
--   ADD COLUMN `min_rate_increase_percent` decimal(5,2) DEFAULT 0;

-- =====================================================
-- 1. validation_projects  (main table)
-- =====================================================
CREATE TABLE IF NOT EXISTS `validation_projects` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_code` varchar(50) NOT NULL COMMENT 'Platform Project ID',
  `project_title` varchar(255) NOT NULL,
  `internal_reference` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `validation_objective` text DEFAULT NULL,
  `physician_instructions` text DEFAULT NULL,
  `start_date` date DEFAULT NULL,
  `deadline` date DEFAULT NULL,
  `priority` enum('low','normal','high','urgent') DEFAULT 'normal',
  `developer_id` int NOT NULL,
  `medical_department_id` int NOT NULL,
  `base_hourly_rate` decimal(10,2) NOT NULL,
  `developer_hourly_rate` decimal(10,2) NOT NULL COMMENT 'Physician hourly rate (Setup step)',
  `platform_fee_percent` decimal(5,2) DEFAULT 15.00,
  `physician_count` int DEFAULT 0,
  `reserved_hours` decimal(10,2) DEFAULT 0.00 COMMENT 'hours_per_physician * physician_count',
  `physician_compensation` decimal(12,2) DEFAULT 0.00,
  `platform_fee_amount` decimal(12,2) DEFAULT 0.00,
  `total_estimated_cost` decimal(12,2) DEFAULT 0.00,
  `use_kasm` tinyint DEFAULT 1,
  `kasm_workspace_url` varchar(500) DEFAULT NULL,
  `kasm_workspace_reference` varchar(255) DEFAULT NULL,
  `anonymized_case_id_prefix` varchar(50) DEFAULT NULL,
  `workspace_available_from` date DEFAULT NULL,
  `workspace_available_until` date DEFAULT NULL,
  `physician_access_expiry` date DEFAULT NULL,
  `workspace_usage_guidelines` text DEFAULT NULL,
  `physician_login_instructions` text DEFAULT NULL,
  `technical_support_email` varchar(255) DEFAULT NULL,
  `payment_method` enum('credit_card','wire_transfer','ach') DEFAULT NULL,
  `funding_confirmed` tinyint DEFAULT 0,
  `status` enum('draft','pending_review','published','archived','rejected') DEFAULT 'draft',
  `rejection_reason` text DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `published_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_project_code` (`project_code`),
  KEY `idx_developer` (`developer_id`),
  KEY `idx_department` (`medical_department_id`),
  KEY `idx_status` (`status`),
  KEY `idx_priority` (`priority`),
  CONSTRAINT `fk_project_developer`
    FOREIGN KEY (`developer_id`) REFERENCES `developer_mst` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_project_department`
    FOREIGN KEY (`medical_department_id`) REFERENCES `medical_departments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 2. project_specializations  (Setup step)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_specializations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `medical_category_id` int NOT NULL,
  `physician_count` int DEFAULT 1,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_project` (`project_id`),
  KEY `idx_category` (`medical_category_id`),
  CONSTRAINT `fk_specialization_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_specialization_category`
    FOREIGN KEY (`medical_category_id`) REFERENCES `medical_categories` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 3. project_eligibility_rules  (Workforce step)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_eligibility_rules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `rule_type` enum('experience','certification','license','rating','other') NOT NULL,
  `rule_name` varchar(255) NOT NULL,
  `rule_value` text DEFAULT NULL,
  `is_required` tinyint DEFAULT 1,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_project` (`project_id`),
  CONSTRAINT `fk_eligibility_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 4. project_volume_settings  (Workforce step)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_volume_settings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `total_cases` int DEFAULT 0,
  `forms_per_case` int DEFAULT 1,
  `hours_per_physician` decimal(10,2) DEFAULT 0.00,
  `forms_per_hour` decimal(10,2) DEFAULT 0.00,
  `max_forms_per_physician` int DEFAULT 0,
  `independent_review_count` int DEFAULT 1,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_volume_project` (`project_id`),
  KEY `idx_project` (`project_id`),
  CONSTRAINT `fk_volume_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 5. project_cases  (generated from total_cases)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_cases` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `case_code` varchar(50) NOT NULL,
  `case_number` int NOT NULL,
  `status` enum('pending','assigned','in_progress','completed') DEFAULT 'pending',
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_case_code` (`project_id`, `case_code`),
  KEY `idx_project` (`project_id`),
  CONSTRAINT `fk_case_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 6. project_case_form_mapping  (Tools step)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_case_form_mapping` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `case_id` int NOT NULL,
  `form_template_id` int NOT NULL,
  `form_order` int DEFAULT 1,
  `is_required` tinyint DEFAULT 1,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_project` (`project_id`),
  KEY `idx_case` (`case_id`),
  KEY `idx_form_template` (`form_template_id`),
  CONSTRAINT `fk_mapping_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mapping_case`
    FOREIGN KEY (`case_id`) REFERENCES `project_cases` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mapping_form`
    FOREIGN KEY (`form_template_id`) REFERENCES `form_templates` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 7. project_terms_acceptance  (Publish step)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_terms_acceptance` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `payment_method` enum('credit_card','wire_transfer','ach') DEFAULT NULL,
  `payment_terms_accepted` tinyint DEFAULT 0,
  `payment_terms_accepted_at` datetime DEFAULT NULL,
  `escrow_terms_accepted` tinyint DEFAULT 0,
  `escrow_terms_accepted_at` datetime DEFAULT NULL,
  `funding_confirmed` tinyint DEFAULT 0,
  `funding_confirmed_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_terms_project` (`project_id`),
  KEY `idx_project` (`project_id`),
  CONSTRAINT `fk_terms_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 8. project_submission_checklist  (Publish step)
-- =====================================================
CREATE TABLE IF NOT EXISTS `project_submission_checklist` (
  `id` int NOT NULL AUTO_INCREMENT,
  `project_id` int NOT NULL,
  `checklist_item` varchar(255) NOT NULL,
  `is_completed` tinyint DEFAULT 0,
  `completed_at` datetime DEFAULT NULL,
  `sort_order` int DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_checklist_item` (`project_id`, `sort_order`),
  KEY `idx_project` (`project_id`),
  CONSTRAINT `fk_checklist_project`
    FOREIGN KEY (`project_id`) REFERENCES `validation_projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- Table list (8):
-- 1. validation_projects
-- 2. project_specializations
-- 3. project_eligibility_rules
-- 4. project_volume_settings
-- 5. project_cases
-- 6. project_case_form_mapping
-- 7. project_terms_acceptance
-- 8. project_submission_checklist
-- =====================================================
