-- ============================================
-- ADMIN RBAC SYSTEM TABLES
-- ============================================

-- 1. Admin Roles Table
CREATE TABLE admin_roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE COMMENT 'e.g., Super Administrator, Operations Admin',
  description TEXT COMMENT 'Role description',
  is_system TINYINT(1) DEFAULT 0 COMMENT '1=system role (cannot delete), 0=custom role',
  created_by INT NULL COMMENT 'admin id who created this role',
  created_at DATETIME DEFAULT NULL,
  updated_at DATETIME DEFAULT NULL,
  status TINYINT DEFAULT 1 COMMENT '1=active, 0=inactive',
  INDEX idx_status (status),
  INDEX idx_is_system (is_system)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Admin Modules Table
CREATE TABLE admin_modules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE COMMENT 'e.g., developers, physicians, forms, projects',
  display_name VARCHAR(100) NOT NULL COMMENT 'UI display name',
  description TEXT NULL,
  icon VARCHAR(50) NULL COMMENT 'Icon identifier for UI',
  sort_order INT DEFAULT 0 COMMENT 'Display order in UI',
  created_at DATETIME DEFAULT NULL,
  updated_at DATETIME DEFAULT NULL,
  status TINYINT DEFAULT 1 COMMENT '1=active, 0=inactive',
  INDEX idx_status (status),
  INDEX idx_sort_order (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Admin Permissions Table
CREATE TABLE admin_permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE COMMENT 'e.g., view, create, edit, delete, approve, reject',
  display_name VARCHAR(50) NOT NULL COMMENT 'UI display name',
  description TEXT NULL,
  created_at DATETIME DEFAULT NULL,
  updated_at DATETIME DEFAULT NULL,
  status TINYINT DEFAULT 1 COMMENT '1=active, 0=inactive',
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Role Module Permissions Junction Table
CREATE TABLE role_module_permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role_id INT NOT NULL,
  module_id INT NOT NULL,
  permission_id INT NOT NULL,
  created_at DATETIME DEFAULT NULL,
  created_by INT NULL COMMENT 'admin id who granted this permission',
  status TINYINT DEFAULT 1 COMMENT '1=active, 0=inactive',
  UNIQUE KEY unique_role_module_permission (role_id, module_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE CASCADE,
  FOREIGN KEY (module_id) REFERENCES admin_modules(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES admin_permissions(id) ON DELETE CASCADE,
  INDEX idx_role_id (role_id),
  INDEX idx_module_id (module_id),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Admin Role Assignments Table
CREATE TABLE admin_role_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NOT NULL,
  role_id INT NOT NULL,
  assigned_by INT NULL COMMENT 'admin id who assigned this role',
  assigned_at DATETIME DEFAULT NULL,
  status TINYINT DEFAULT 1 COMMENT '1=active, 0=inactive',
  UNIQUE KEY unique_admin_role (admin_id, role_id),
  FOREIGN KEY (admin_id) REFERENCES admin_mst(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE CASCADE,
  INDEX idx_admin_id (admin_id),
  INDEX idx_role_id (role_id),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Add primary_role_id to admin_mst (for quick lookup)
ALTER TABLE admin_mst
ADD COLUMN primary_role_id INT NULL COMMENT 'Primary role reference for quick lookup',
ADD FOREIGN KEY (primary_role_id) REFERENCES admin_roles(id) ON DELETE SET NULL;
