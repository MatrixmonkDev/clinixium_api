import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';
import AdminRoleAssignment from './AdminRoleAssignment.js';
import RoleModulePermission from './RoleModulePermission.js';

class Admin {
  static async create(data) {
    const {
      user_id,
      user_name,
      user_mname,
      user_lname,
      thumbnail,
      user_email,
      user_password,
      rand_key,
    } = data;

    const query = `
      INSERT INTO admin_mst (
        user_id, user_name, user_mname, user_lname,
        thumbnail, user_email, user_password, rand_key,
        insert_date, last_login, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const now = getCurrentTimestampString();
    const [result] = await pool.execute(query, [
      user_id,
      user_name,
      user_mname ?? null,
      user_lname ?? null,
      thumbnail ?? null,
      user_email,
      user_password,
      rand_key ?? null,
      now,
      now,
      1,
    ]);

    return result.insertId;
  }

  static async findByEmail(email) {
    const query = 'SELECT * FROM admin_mst WHERE user_email = ?';
    const [rows] = await pool.execute(query, [email]);
    return rows[0];
  }

  static async findByUserId(userId) {
    const query = 'SELECT * FROM admin_mst WHERE user_id = ?';
    const [rows] = await pool.execute(query, [userId]);
    return rows[0];
  }

  static async findById(id) {
    const query = 'SELECT * FROM admin_mst WHERE id = ?';
    const [rows] = await pool.execute(query, [id]);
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

    values.push(id);
    const query = `UPDATE admin_mst SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async updateLoginAttempts(id, attempts, lockedUntil = null) {
    const query = `
      UPDATE admin_mst
      SET failed_login_attempts = ?, locked_until = ?
      WHERE id = ?
    `;
    await pool.execute(query, [attempts, lockedUntil, id]);
  }

  static async updateTwoFactor(id, data) {
    const fields = [];
    const values = [];

    if (data.two_factor_enabled !== undefined) {
      fields.push('two_factor_enabled = ?');
      values.push(data.two_factor_enabled);
    }
    if (data.two_factor_method !== undefined) {
      fields.push('two_factor_method = ?');
      values.push(data.two_factor_method);
    }
    if (data.two_factor_secret !== undefined) {
      fields.push('two_factor_secret = ?');
      values.push(data.two_factor_secret);
    }
    if (data.two_factor_recovery_codes !== undefined) {
      fields.push('two_factor_recovery_codes = ?');
      values.push(data.two_factor_recovery_codes);
    }
    if (data.two_factor_confirmed_at !== undefined) {
      fields.push('two_factor_confirmed_at = ?');
      values.push(data.two_factor_confirmed_at);
    }

    if (fields.length === 0) return;

    values.push(id);
    const query = `UPDATE admin_mst SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async getPublicProfile(id) {
    const query = `
      SELECT
        id, user_id, user_name, user_mname, user_lname,
        thumbnail, user_email, insert_date, last_login, status,
        two_factor_enabled, two_factor_method, two_factor_confirmed_at,
        primary_role_id
      FROM admin_mst
      WHERE id = ?
    `;
    const [rows] = await pool.execute(query, [id]);
    const admin = rows[0];

    if (admin && admin.thumbnail) {
      const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
      admin.thumbnail = `${baseUrl}${admin.thumbnail}`;
    }

    return admin;
  }

  static async getRoles(adminId) {
    return await AdminRoleAssignment.getAdminRoles(adminId);
  }

  static async getAllPermissions(adminId) {
    const roles = await AdminRoleAssignment.getAdminRoles(adminId);
    if (!roles || roles.length === 0) return {};

    const roleIds = roles.map(r => r.id);
    const placeholders = roleIds.map(() => '?').join(',');

    const query = `
      SELECT m.name as module_name, p.name as permission_name
      FROM role_module_permissions rmp
      INNER JOIN admin_modules m ON rmp.module_id = m.id
      INNER JOIN admin_permissions p ON rmp.permission_id = p.id
      WHERE rmp.role_id IN (${placeholders})
      AND rmp.status = 1 AND m.status = 1 AND p.status = 1
    `;
    const [rows] = await pool.execute(query, roleIds);

    const permissions = {};
    rows.forEach(row => {
      if (!permissions[row.module_name]) {
        permissions[row.module_name] = [];
      }
      if (!permissions[row.module_name].includes(row.permission_name)) {
        permissions[row.module_name].push(row.permission_name);
      }
    });

    return permissions;
  }

  static async hasPermission(adminId, moduleName, permissionName) {
    const roles = await AdminRoleAssignment.getAdminRoles(adminId);
    if (!roles || roles.length === 0) return false;

    for (const role of roles) {
      const has = await RoleModulePermission.hasPermission(role.id, moduleName, permissionName);
      if (has) return true;
    }

    return false;
  }

  static async listStaff(filters = {}) {
    let query = `
      SELECT a.id, a.user_id, a.user_name, a.user_mname, a.user_lname,
             a.user_email, a.thumbnail, a.last_login, a.status, a.primary_role_id,
             r.name as primary_role_name
      FROM admin_mst a
      LEFT JOIN admin_roles r ON a.primary_role_id = r.id
      WHERE a.status != 3
    `;
    const params = [];

    if (filters.search) {
      query += ` AND (a.user_name LIKE ? OR a.user_lname LIKE ? OR a.user_email LIKE ?)`;
      const searchParam = `%${filters.search}%`;
      params.push(searchParam, searchParam, searchParam);
    }

    if (filters.role_id) {
      query += ` AND a.primary_role_id = ?`;
      params.push(filters.role_id);
    }

    if (filters.status !== undefined) {
      query += ` AND a.status = ?`;
      params.push(filters.status);
    }

    const page = parseInt(filters.page) || 1;
    const limit = parseInt(filters.limit) || 10;
    const offset = (page - 1) * limit;

    query += ` ORDER BY a.id DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [rows] = await pool.execute(query, params);

    const countQuery = `
      SELECT COUNT(*) as total
      FROM admin_mst a
      WHERE a.status != 3
      ${filters.search ? `AND (a.user_name LIKE ? OR a.user_lname LIKE ? OR a.user_email LIKE ?)` : ''}
      ${filters.role_id ? `AND a.primary_role_id = ?` : ''}
      ${filters.status !== undefined ? `AND a.status = ?` : ''}
    `;
    const countParams = [];
    if (filters.search) {
      const searchParam = `%${filters.search}%`;
      countParams.push(searchParam, searchParam, searchParam);
    }
    if (filters.role_id) countParams.push(filters.role_id);
    if (filters.status !== undefined) countParams.push(filters.status);

    const [countRows] = await pool.execute(countQuery, countParams);
    const total = countRows[0].total;

    return {
      staff: rows,
      pagination: {
        current_page: page,
        total_pages: Math.ceil(total / limit),
        total_records: total,
        per_page: limit
      }
    };
  }
}

export default Admin;
