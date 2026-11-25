import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class AdminRole {
  static async create(data) {
    const { name, description, is_system, created_by } = data;
    const now = getCurrentTimestampString();
    const query = `
      INSERT INTO admin_roles (name, description, is_system, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await pool.execute(query, [name, description, is_system || 0, created_by || null, now, now]);
    return result.insertId;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM admin_roles WHERE status = 1';
    const params = [];

    if (filters.is_system !== undefined) {
      query += ' AND is_system = ?';
      params.push(filters.is_system);
    }

    query += ' ORDER BY id ASC';
    const [rows] = await pool.execute(query, params);
    return rows;
  }

  static async findById(id) {
    const query = 'SELECT * FROM admin_roles WHERE id = ? AND status = 1';
    const [rows] = await pool.execute(query, [id]);
    return rows[0];
  }

  static async findByName(name) {
    const query = 'SELECT * FROM admin_roles WHERE name = ? AND status = 1';
    const [rows] = await pool.execute(query, [name]);
    return rows[0];
  }

  static async update(id, data) {
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return;

    const now = getCurrentTimestampString();
    fields.push('updated_at = ?');
    values.push(now);
    values.push(id);

    const query = `UPDATE admin_roles SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async delete(id) {
    const query = 'UPDATE admin_roles SET status = 0 WHERE id = ?';
    await pool.execute(query, [id]);
  }

  static async getUserCount(roleId) {
    const query = `
      SELECT COUNT(*) as count
      FROM admin_role_assignments
      WHERE role_id = ? AND status = 1
    `;
    const [rows] = await pool.execute(query, [roleId]);
    return rows[0].count;
  }

  static async getPermissions(roleId) {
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
}

export default AdminRole;
