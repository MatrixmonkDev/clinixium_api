import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class AdminRoleAssignment {
  static async assign(data) {
    const { admin_id, role_id, assigned_by } = data;
    const now = getCurrentTimestampString();
    const query = `
      INSERT INTO admin_role_assignments (admin_id, role_id, assigned_by, assigned_at)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE status = 1, assigned_by = VALUES(assigned_by)
    `;
    await pool.execute(query, [admin_id, role_id, assigned_by || null, now]);
  }

  static async remove(adminId, roleId) {
    const query = `
      UPDATE admin_role_assignments
      SET status = 0
      WHERE admin_id = ? AND role_id = ?
    `;
    await pool.execute(query, [adminId, roleId]);
  }

  static async removeAllForAdmin(adminId) {
    const query = 'UPDATE admin_role_assignments SET status = 0 WHERE admin_id = ?';
    await pool.execute(query, [adminId]);
  }

  static async getAdminRoles(adminId) {
    const query = `
      SELECT r.id, r.name, r.description, r.is_system
      FROM admin_role_assignments ara
      INNER JOIN admin_roles r ON ara.role_id = r.id
      WHERE ara.admin_id = ? AND ara.status = 1 AND r.status = 1
    `;
    const [rows] = await pool.execute(query, [adminId]);
    return rows;
  }

  static async getRoleAdmins(roleId) {
    const query = `
      SELECT a.id, a.user_name, a.user_lname, a.user_email, a.thumbnail
      FROM admin_role_assignments ara
      INNER JOIN admin_mst a ON ara.admin_id = a.id
      WHERE ara.role_id = ? AND ara.status = 1 AND a.status = 1
    `;
    const [rows] = await pool.execute(query, [roleId]);
    return rows;
  }

  static async setPrimaryRole(adminId, roleId) {
    const query = 'UPDATE admin_mst SET primary_role_id = ? WHERE id = ?';
    await pool.execute(query, [roleId, adminId]);
  }
}

export default AdminRoleAssignment;
