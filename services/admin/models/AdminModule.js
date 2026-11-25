import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class AdminModule {
  static async create(data) {
    const { name, display_name, description, icon, sort_order } = data;
    const now = getCurrentTimestampString();
    const query = `
      INSERT INTO admin_modules (name, display_name, description, icon, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await pool.execute(query, [name, display_name, description, icon, sort_order || 0, now, now]);
    return result.insertId;
  }

  static async findAll() {
    const query = 'SELECT * FROM admin_modules WHERE status = 1 ORDER BY sort_order ASC, id ASC';
    const [rows] = await pool.execute(query);
    return rows;
  }

  static async findById(id) {
    const query = 'SELECT * FROM admin_modules WHERE id = ? AND status = 1';
    const [rows] = await pool.execute(query, [id]);
    return rows[0];
  }

  static async findByName(name) {
    const query = 'SELECT * FROM admin_modules WHERE name = ? AND status = 1';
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

    const query = `UPDATE admin_modules SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async delete(id) {
    const query = 'UPDATE admin_modules SET status = 0 WHERE id = ?';
    await pool.execute(query, [id]);
  }
}

export default AdminModule;
