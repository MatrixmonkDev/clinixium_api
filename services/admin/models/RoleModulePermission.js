import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class RoleModulePermission {
  static async assign(data) {
    const { role_id, module_id, permission_id, created_by } = data;
    const now = getCurrentTimestampString();
    const query = `
      INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_by, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE status = 1, created_by = VALUES(created_by)
    `;
    await pool.execute(query, [role_id, module_id, permission_id, created_by || null, now]);
  }

  static async remove(roleId, moduleId, permissionId) {
    const query = `
      UPDATE role_module_permissions
      SET status = 0
      WHERE role_id = ? AND module_id = ? AND permission_id = ?
    `;
    await pool.execute(query, [roleId, moduleId, permissionId]);
  }

  static async removeAllForRole(roleId) {
    const query = 'UPDATE role_module_permissions SET status = 0 WHERE role_id = ?';
    await pool.execute(query, [roleId]);
  }

  static async getRolePermissions(roleId) {
    const query = `
      SELECT m.id as module_id, m.name as module_name, m.display_name as module_display_name,
             p.id as permission_id, p.name as permission_name, p.display_name as permission_display_name
      FROM role_module_permissions rmp
      INNER JOIN admin_modules m ON rmp.module_id = m.id
      INNER JOIN admin_permissions p ON rmp.permission_id = p.id
      WHERE rmp.role_id = ? AND rmp.status = 1 AND m.status = 1 AND p.status = 1
      ORDER BY m.sort_order, p.id
    `;
    const [rows] = await pool.execute(query, [roleId]);
    return rows;
  }

  static async setRolePermissions(roleId, modulePermissions, createdBy) {
    await this.removeAllForRole(roleId);

    if (modulePermissions.length === 0) return;

    const now = getCurrentTimestampString();
    const values = modulePermissions.map(mp => [
      roleId,
      mp.module_id,
      mp.permission_id,
      createdBy || null,
      now
    ]);

    const placeholders = values.map(() => '(?, ?, ?, ?, ?)').join(', ');
    const flatValues = values.flat();

    const query = `
      INSERT INTO role_module_permissions (role_id, module_id, permission_id, created_by, created_at)
      VALUES ${placeholders}
    `;
    await pool.execute(query, flatValues);
  }

  static async hasPermission(roleId, moduleName, permissionName) {
    const query = `
      SELECT COUNT(*) as count
      FROM role_module_permissions rmp
      INNER JOIN admin_modules m ON rmp.module_id = m.id
      INNER JOIN admin_permissions p ON rmp.permission_id = p.id
      WHERE rmp.role_id = ? AND m.name = ? AND p.name = ?
      AND rmp.status = 1 AND m.status = 1 AND p.status = 1
    `;
    const [rows] = await pool.execute(query, [roleId, moduleName, permissionName]);
    return rows[0].count > 0;
  }
}

export default RoleModulePermission;
