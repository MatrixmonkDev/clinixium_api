-- ============================================
-- RBAC SEED DATA
-- ============================================

-- 1. Default Modules
INSERT INTO admin_modules (name, display_name, description, sort_order, created_at, updated_at) VALUES
('developers', 'Developers', 'Manage developer accounts and approvals', 1, NOW(), NOW()),
('physicians', 'Physicians', 'Manage physician accounts and approvals', 2, NOW(), NOW()),
('forms', 'Forms', 'Manage form templates and submissions', 3, NOW(), NOW()),
('projects', 'Projects', 'Manage project configurations', 4, NOW(), NOW()),
('workspaces', 'Workspaces', 'Manage workspace settings', 5, NOW(), NOW()),
('payments', 'Payments', 'Manage payment transactions', 6, NOW(), NOW()),
('disputes', 'Disputes', 'Handle payment disputes', 7, NOW(), NOW()),
('reports', 'Reports', 'View and generate reports', 8, NOW(), NOW()),
('staff', 'Staff', 'Manage admin staff and roles', 9, NOW(), NOW()),
('settings', 'Settings', 'System configuration', 10, NOW(), NOW());

-- 2. Universal Permissions (all possible permissions in the system)
INSERT INTO admin_permissions (name, display_name, description, created_at, updated_at) VALUES
('view', 'View', 'Can view records', NOW(), NOW()),
('create', 'Create', 'Can create new records', NOW(), NOW()),
('edit', 'Edit', 'Can edit existing records', NOW(), NOW()),
('delete', 'Delete', 'Can delete records', NOW(), NOW()),
('approve', 'Approve', 'Can approve records', NOW(), NOW()),
('reject', 'Reject', 'Can reject records', NOW(), NOW()),
('refund', 'Refund', 'Can process refunds', NOW(), NOW()),
('dispute', 'Dispute', 'Can handle disputes', NOW(), NOW()),
('export', 'Export', 'Can export data', NOW(), NOW()),
('import', 'Import', 'Can import data', NOW(), NOW()),
('manage', 'Manage', 'Full administrative control', NOW(), NOW());

-- 3. Default System Roles
INSERT INTO admin_roles (name, description, is_system, created_at, updated_at) VALUES
('Super Administrator', 'Full system access and control', 1, NOW(), NOW()),
('Operations Admin', 'Manage operations and approvals', 1, NOW(), NOW()),
('Finance Admin', 'Manage payments and disputes', 1, NOW(), NOW()),
('Verification Admin', 'Handle account verifications', 1, NOW(), NOW());

-- 4. Super Administrator Full Access (All permissions for all modules)
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at)
SELECT 1, m.id, p.id, NOW()
FROM admin_modules m
CROSS JOIN admin_permissions p;

-- 5. Operations Admin Permissions
-- Developers: view, create, edit, approve, reject
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(2, 1, 1, NOW()), -- developers - view
(2, 1, 2, NOW()), -- developers - create
(2, 1, 3, NOW()), -- developers - edit
(2, 1, 5, NOW()), -- developers - approve
(2, 1, 6, NOW()); -- developers - reject

-- Physicians: view, create, edit, approve, reject
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(2, 2, 1, NOW()), -- physicians - view
(2, 2, 2, NOW()), -- physicians - create
(2, 2, 3, NOW()), -- physicians - edit
(2, 2, 5, NOW()), -- physicians - approve
(2, 2, 6, NOW()); -- physicians - reject

-- Forms: view, create, edit, approve, reject
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(2, 3, 1, NOW()), -- forms - view
(2, 3, 2, NOW()), -- forms - create
(2, 3, 3, NOW()), -- forms - edit
(2, 3, 5, NOW()), -- forms - approve
(2, 3, 6, NOW()); -- forms - reject

-- Settings: view, create, edit, delete (no approve/reject)
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(2, 10, 1, NOW()), -- settings - view
(2, 10, 2, NOW()), -- settings - create
(2, 10, 3, NOW()), -- settings - edit
(2, 10, 4, NOW()); -- settings - delete

-- 6. Finance Admin Permissions
-- Payments: view, create, edit, delete, refund
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(3, 6, 1, NOW()), -- payments - view
(3, 6, 2, NOW()), -- payments - create
(3, 6, 3, NOW()), -- payments - edit
(3, 6, 4, NOW()), -- payments - delete
(3, 6, 7, NOW()); -- payments - refund

-- Disputes: view, create, edit, delete, dispute
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(3, 7, 1, NOW()), -- disputes - view
(3, 7, 2, NOW()), -- disputes - create
(3, 7, 3, NOW()), -- disputes - edit
(3, 7, 4, NOW()), -- disputes - delete
(3, 7, 8, NOW()); -- disputes - dispute

-- Reports: view, export
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(3, 8, 1, NOW()), -- reports - view
(3, 8, 9, NOW()); -- reports - export

-- 7. Verification Admin Permissions
-- Developers: view, approve, reject
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(4, 1, 1, NOW()), -- developers - view
(4, 1, 5, NOW()), -- developers - approve
(4, 1, 6, NOW()); -- developers - reject

-- Physicians: view, approve, reject
INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_at) VALUES
(4, 2, 1, NOW()), -- physicians - view
(4, 2, 5, NOW()), -- physicians - approve
(4, 2, 6, NOW()); -- physicians - reject

-- 8. Assign Super Administrator role to first admin (id=2)
INSERT INTO admin_role_assignments (admin_id, role_id, assigned_by, assigned_at) VALUES
(2, 1, 2, NOW());

-- Update primary_role_id for admin id=2
UPDATE admin_mst SET primary_role_id = 1 WHERE id = 2;
