-- Kasm Credentials Table for Developer Kasm User Management
-- Stores Kasm user credentials linked to developers

CREATE TABLE IF NOT EXISTS kasm_credentials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  developer_mst_id INT NOT NULL COMMENT 'Reference to developer_mst table',
  kasm_user_id VARCHAR(255) COMMENT 'Kasm user UUID from Kasm API',
  kasm_username VARCHAR(255) NOT NULL COMMENT 'Username used in Kasm (developer email)',
  kasm_password VARCHAR(255) NOT NULL COMMENT 'Encrypted password for Kasm',
  kasm_url VARCHAR(255) COMMENT 'Kasm instance URL for developer reference',
  status TINYINT(1) DEFAULT 1 COMMENT '1 = active, 0 = inactive/disabled',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT 'When credentials were created',
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Last update timestamp',
  created_by INT COMMENT 'Admin user ID who created the credentials',
  updated_by INT COMMENT 'Admin user ID who last updated the credentials',
  INDEX idx_developer_mst_id (developer_mst_id),
  INDEX idx_kasm_user_id (kasm_user_id),
  INDEX idx_status (status),
  UNIQUE KEY unique_developer_kasm (developer_mst_id, status),
  FOREIGN KEY (developer_mst_id) REFERENCES developer_mst(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
