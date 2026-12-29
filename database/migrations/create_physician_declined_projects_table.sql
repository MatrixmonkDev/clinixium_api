-- ================================================
-- PHYSICIAN DECLINED PROJECTS TABLE
-- ================================================
-- Tracks projects that physicians have declined
-- Physicians can decline projects without requesting access
-- and can revoke the decline later to request access

CREATE TABLE IF NOT EXISTS physician_declined_projects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  physician_id BIGINT UNSIGNED NOT NULL COMMENT 'Reference to physicians',
  project_id INT NOT NULL COMMENT 'Reference to validation_projects',
  decline_reason TEXT NULL COMMENT 'Optional reason for declining',
  declined_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT 'When physician declined the project',
  is_active TINYINT DEFAULT 1 COMMENT '1=active, 0=revoked/soft deleted',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY unique_physician_project (physician_id, project_id),
  INDEX idx_physician (physician_id),
  INDEX idx_project (project_id),
  INDEX idx_is_active (is_active),

  FOREIGN KEY (physician_id) REFERENCES physicians(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES validation_projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tracks projects declined by physicians';
