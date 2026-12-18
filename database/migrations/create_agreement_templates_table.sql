-- Create agreement_templates table for storing agreement content
CREATE TABLE IF NOT EXISTS agreement_templates (
  id INT PRIMARY KEY AUTO_INCREMENT,
  doc_type_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL COMMENT 'Full agreement text/content',
  version VARCHAR(20) NOT NULL COMMENT 'e.g., 1.0, 2.0',
  effective_date DATETIME NOT NULL,
  is_current TINYINT DEFAULT 1 COMMENT '1=active version, 0=archived',
  status TINYINT DEFAULT 1,
  created_at DATETIME NOT NULL,
  created_by INT NOT NULL COMMENT 'admin_id',
  updated_at DATETIME NULL,
  updated_by INT NULL,
  FOREIGN KEY (doc_type_id) REFERENCES doc_types(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES admin_mst(id) ON DELETE SET NULL,
  FOREIGN KEY (updated_by) REFERENCES admin_mst(id) ON DELETE SET NULL,
  INDEX idx_doc_type (doc_type_id),
  INDEX idx_is_current (is_current),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
